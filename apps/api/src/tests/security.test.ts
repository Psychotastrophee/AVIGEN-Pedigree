import { describe, it, expect, afterEach, beforeAll, vi } from 'vitest';
import express from 'express';
import multer from 'multer';
import supertest from 'supertest';
import {
  assertNotLocked,
  clearFailures,
  recordFailure,
  sameOriginWrites,
  weakPasswordReason,
} from '../lib/security.js';
import { errorHandler } from '../lib/http.js';
import { redactBird } from '../routes/birds.js';
import { takeDailySlot } from '../routes/assistant.js';
import { memoryBackend, SharedStore, useCounterBackend } from '../lib/counters.js';
import { isBreached } from '../lib/breached.js';
import { passwordHash, verifyPassword } from '../lib/auth.js';

// The counters normally live in the database; these unit tests use the same logic in memory.
beforeAll(() => useCounterBackend(memoryBackend()));

describe('shared counters', () => {
  afterEach(() => vi.useRealTimers());

  it('counts hits within a window and starts again once it ends', async () => {
    vi.useFakeTimers();
    const store = new SharedStore('test');
    store.init({ windowMs: 60_000 } as never);
    expect((await store.increment('1.2.3.4')).totalHits).toBe(1);
    expect((await store.increment('1.2.3.4')).totalHits).toBe(2);
    expect((await store.increment('5.6.7.8')).totalHits).toBe(1); // other addresses are separate
    await store.decrement('1.2.3.4');
    expect((await store.increment('1.2.3.4')).totalHits).toBe(2);
    vi.advanceTimersByTime(60_001);
    expect((await store.increment('1.2.3.4')).totalHits).toBe(1);
  });

  it('keeps separate limits apart', async () => {
    const a = new SharedStore('a');
    const b = new SharedStore('b');
    a.init({ windowMs: 60_000 } as never);
    b.init({ windowMs: 60_000 } as never);
    await a.increment('same-key');
    expect((await b.increment('same-key')).totalHits).toBe(1);
  });
});

describe('password policy', () => {
  it('rejects short, common and repetitive passwords', () => {
    expect(weakPasswordReason('short1!')).toMatch(/15 characters/);
    expect(weakPasswordReason('Fourteen-chars')).toMatch(/15 characters/);
    expect(weakPasswordReason('Password1234567')).toMatch(/too common/);
    expect(weakPasswordReason('administrator123')).toMatch(/too common/);
    expect(weakPasswordReason('aaaaaaaaaaaaaaaa')).toMatch(/repeat/);
    // No composition rules (NIST SP 800-63B): a long number is judged by the blocklists only.
    expect(weakPasswordReason('480613927755102')).toBeNull();
  });

  it('rejects passwords containing the email name', () => {
    expect(weakPasswordReason('marianne-loft-2026', 'marianne@example.test')).toMatch(/email/);
  });

  it('checks breached passwords without sending the password (k-anonymity)', async () => {
    // SHA-1 of "password" is 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8.
    let asked = '';
    const fake = (async (url: string) => {
      asked = url;
      return new Response(
        '1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\n0000000000000000000000000000000000A:0',
      );
    }) as unknown as typeof fetch;
    expect(await isBreached('password', fake)).toBe(true);
    expect(asked).toBe('https://api.pwnedpasswords.com/range/5BAA6');
    expect(await isBreached('a-password-nobody-has-used-yet', fake)).toBe(false);
    const down = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await isBreached('password', down)).toBe(false); // fails open
  });

  it('matches Unicode passwords however they were typed (NFKC)', async () => {
    const composed = 'Caf\u00e9-au-lait-2026!'; // é as one character
    const decomposed = 'Cafe\u0301-au-lait-2026!'; // e + combining accent
    const hash = await passwordHash(composed);
    expect(await verifyPassword(decomposed, hash)).toBe(true);
    expect(await verifyPassword('Cafe-au-lait-2026!', hash)).toBe(false);
  });

  it('accepts a long, unpredictable password', () => {
    expect(weakPasswordReason('Integration-Test-2026!', 'someone@example.test')).toBeNull();
  });
});

describe('account lockout', () => {
  afterEach(() => vi.useRealTimers());

  it('locks an account after eight wrong passwords and unlocks it later', async () => {
    vi.useFakeTimers();
    const account = `lock-${Date.now()}@example.test`;
    for (let i = 0; i < 7; i++) await recordFailure(account);
    await expect(assertNotLocked(account)).resolves.toBeUndefined();
    await recordFailure(account);
    await expect(assertNotLocked(account)).rejects.toThrow(/Too many wrong passwords/);
    vi.advanceTimersByTime(15 * 60 * 1000 + 1000);
    await expect(assertNotLocked(account)).resolves.toBeUndefined();
  });

  it('keeps the lock for the full period after the last failure', async () => {
    vi.useFakeTimers();
    const account = `late-${Date.now()}@example.test`;
    await recordFailure(account);
    vi.advanceTimersByTime(14 * 60 * 1000); // near the end of the failure window
    for (let i = 0; i < 7; i++) await recordFailure(account);
    vi.advanceTimersByTime(5 * 60 * 1000); // the first failure's window has ended
    await expect(assertNotLocked(account)).rejects.toThrow(/Too many wrong passwords/);
  });

  it('forgets failures after a correct sign-in', async () => {
    const account = `clear-${Date.now()}@example.test`;
    for (let i = 0; i < 7; i++) await recordFailure(account);
    await clearFailures(account);
    await recordFailure(account);
    await expect(assertNotLocked(account)).resolves.toBeUndefined();
  });
});

describe('cross-site write protection', () => {
  const app = express();
  app.use(sameOriginWrites('https://avigen.example'));
  app.all('/x', (_req, res) => res.json({ ok: true }));
  app.use(errorHandler);

  it('allows reads from anywhere and writes from the site itself', async () => {
    expect((await supertest(app).get('/x').set('Origin', 'https://evil.example')).status).toBe(200);
    expect((await supertest(app).post('/x').set('Origin', 'https://avigen.example')).status).toBe(
      200,
    );
    expect((await supertest(app).post('/x').set('Sec-Fetch-Site', 'same-origin')).status).toBe(200);
  });

  it('refuses writes from another site', async () => {
    expect((await supertest(app).post('/x').set('Origin', 'https://evil.example')).status).toBe(
      403,
    );
    expect((await supertest(app).delete('/x').set('Sec-Fetch-Site', 'cross-site')).status).toBe(
      403,
    );
    expect((await supertest(app).patch('/x').set('Origin', 'null')).status).toBe(403);
  });
});

describe('error responses', () => {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.post('/json', (_req, res) => res.json({ ok: true }));
  app.post('/upload', multer({ limits: { fileSize: 10 } }).single('file'), (_req, res) =>
    res.json({ ok: true }),
  );
  app.post('/boom', () => {
    throw new Error('secret internal detail');
  });
  app.use(errorHandler);

  it('answers malformed and oversized bodies with 4xx, not 500', async () => {
    const bad = await supertest(app)
      .post('/json')
      .set('Content-Type', 'application/json')
      .send('{"a":');
    expect(bad.status).toBe(400);
    const big = await supertest(app)
      .post('/json')
      .send({ text: 'x'.repeat(5000) });
    expect(big.status).toBe(413);
  });

  it('answers oversized uploads with 413', async () => {
    const r = await supertest(app).post('/upload').attach('file', Buffer.alloc(100), 'a.png');
    expect(r.status).toBe(413);
    expect(r.body.error).toBe('That file is too large.');
  });

  it('never leaks internal error messages', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await supertest(app).post('/boom');
    spy.mockRestore();
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('secret');
  });
});

describe('bird redaction', () => {
  const bird = {
    id: 'b1',
    name: 'Blue',
    ownerId: 'u1',
    reviewNote: 'internal',
    owner: { email: 'o@x' },
  };
  const user = (id: string, role: 'USER' | 'ADMIN' = 'USER') =>
    ({ id, role }) as unknown as Express.Request['authUser'];

  it('hides owner details and review notes from visitors and other members', () => {
    for (const viewer of [undefined, user('u2')]) {
      const shown = redactBird(viewer, bird);
      expect(shown).toEqual({ id: 'b1', name: 'Blue' });
    }
  });

  it('shows everything to the owner and administrators', () => {
    expect(redactBird(user('u1'), bird)).toEqual(bird);
    expect(redactBird(user('a1', 'ADMIN'), bird)).toEqual(bird);
  });
});

describe('assistant daily ceiling', () => {
  afterEach(() => {
    delete process.env.ASSISTANT_DAILY_LIMIT;
  });

  it('stops answering once the daily limit is used up', async () => {
    process.env.ASSISTANT_DAILY_LIMIT = '1000000';
    expect(await takeDailySlot()).toBe(true); // today's counter now holds 1
    process.env.ASSISTANT_DAILY_LIMIT = '0';
    expect(await takeDailySlot()).toBe(true); // 0 means unlimited
    process.env.ASSISTANT_DAILY_LIMIT = '1';
    expect(await takeDailySlot()).toBe(false);
    expect(await takeDailySlot()).toBe(false); // refusals don't use up anything
    process.env.ASSISTANT_DAILY_LIMIT = '2';
    expect(await takeDailySlot()).toBe(true);
  });
});

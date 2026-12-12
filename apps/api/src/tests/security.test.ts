import { describe, it, expect, afterEach, vi } from 'vitest';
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

describe('password policy', () => {
  it('rejects short, common, repetitive and numeric passwords', () => {
    expect(weakPasswordReason('short1!')).toMatch(/10 characters/);
    expect(weakPasswordReason('Password123')).toMatch(/too common/);
    expect(weakPasswordReason('admin@12345678')).toMatch(/too common/);
    expect(weakPasswordReason('aaaaaaaaaaaa')).toMatch(/repeat/);
    expect(weakPasswordReason('12345678901234')).toMatch(/numbers/);
  });

  it('rejects passwords containing the email name', () => {
    expect(weakPasswordReason('marianne-loft-2026', 'marianne@example.test')).toMatch(/email/);
  });

  it('accepts a long, unpredictable password', () => {
    expect(weakPasswordReason('Integration-Test-2026!', 'someone@example.test')).toBeNull();
  });
});

describe('account lockout', () => {
  afterEach(() => vi.useRealTimers());

  it('locks an account after eight wrong passwords and unlocks it later', () => {
    vi.useFakeTimers();
    const account = `lock-${Date.now()}@example.test`;
    for (let i = 0; i < 7; i++) recordFailure(account);
    expect(() => assertNotLocked(account)).not.toThrow();
    recordFailure(account);
    expect(() => assertNotLocked(account)).toThrow(/Too many wrong passwords/);
    vi.advanceTimersByTime(15 * 60 * 1000 + 1000);
    expect(() => assertNotLocked(account)).not.toThrow();
  });

  it('forgets failures after a correct sign-in', () => {
    const account = `clear-${Date.now()}@example.test`;
    for (let i = 0; i < 7; i++) recordFailure(account);
    clearFailures(account);
    recordFailure(account);
    expect(() => assertNotLocked(account)).not.toThrow();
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

  it('stops answering once the daily limit is used up', () => {
    process.env.ASSISTANT_DAILY_LIMIT = '1000000';
    takeDailySlot(); // make sure today's counter exists
    process.env.ASSISTANT_DAILY_LIMIT = '0';
    expect(takeDailySlot()).toBe(true); // 0 means unlimited
    process.env.ASSISTANT_DAILY_LIMIT = '1';
    expect(takeDailySlot()).toBe(false);
  });
});

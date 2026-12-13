import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import supertest from 'supertest';
// Opt-in, like the other integration tests: point TEST_DATABASE_URL at a SEPARATE
// migrated Postgres database. These tests create and delete their own records there.
const testDatabase = process.env.TEST_DATABASE_URL;

// A 1×1 PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe.skipIf(!testDatabase)('Shared limits, quotas and data removal (isolated database)', () => {
  let app: typeof import('../app.js').default;
  let prisma: typeof import('../lib/db.js').prisma;
  let counters: typeof import('../lib/counters.js').counters;
  let speciesId: string;
  const stamp = Date.now();
  const password = 'Integration-Test-2026!';
  const email = (who: string) => `sec-${who}-${stamp}@example.test`;

  it('serves the privacy contact only when it is a valid address', async () => {
    const before = process.env.PRIVACY_CONTACT_EMAIL;
    try {
      delete process.env.PRIVACY_CONTACT_EMAIL;
      expect((await supertest(app).get('/api/privacy')).body).toEqual({ contact: null });
      process.env.PRIVACY_CONTACT_EMAIL = 'not an address';
      expect((await supertest(app).get('/api/privacy')).body).toEqual({ contact: null });
      process.env.PRIVACY_CONTACT_EMAIL = ' privacy@example.test ';
      expect((await supertest(app).get('/api/privacy')).body).toEqual({
        contact: 'privacy@example.test',
      });
    } finally {
      if (before === undefined) delete process.env.PRIVACY_CONTACT_EMAIL;
      else process.env.PRIVACY_CONTACT_EMAIL = before;
    }
  });

  it('sends the strictest browser policy on API responses', async () => {
    const r = await supertest(app).get('/api/health');
    expect(r.headers['content-security-policy']).toBe(
      "default-src 'none';frame-ancestors 'none';base-uri 'none';form-action 'none'",
    );
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['strict-transport-security']).toMatch(/max-age=63072000/);
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('refuses new passwords shorter than 15 characters', async () => {
    const r = await supertest(app)
      .post('/api/auth/register')
      .send({ name: 'Short pass', email: email('short'), password: 'Fourteen-chars' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/15 characters/);
  });

  async function register(who: string) {
    const agent = supertest.agent(app);
    const r = await agent
      .post('/api/auth/register')
      .send({ name: `Test ${who}`, email: email(who), password });
    expect(r.status).toBe(201);
    return { agent, id: r.body.user.id as string };
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabase;
    process.env.ASSISTANT_ENABLED = 'false';
    app = (await import('../app.js')).default;
    prisma = (await import('../lib/db.js')).prisma;
    counters = (await import('../lib/counters.js')).counters;
    await prisma.rateLimitCounter.deleteMany();
    speciesId = (
      await prisma.species.upsert({
        where: { name: 'Security test pigeon' },
        create: { name: 'Security test pigeon', scientificName: 'Columba livia' },
        update: {},
      })
    ).id;
  });

  afterEach(() => {
    delete process.env.USER_STORAGE_MB;
    delete process.env.CRON_SECRET;
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { email: { startsWith: 'sec-' } } });
    await prisma.birdRequest.deleteMany({ where: { birdName: { startsWith: 'Sec test' } } });
    await prisma.rateLimitCounter.deleteMany();
    await prisma.$disconnect();
  });

  it('counts concurrent hits exactly once each, as one shared total', async () => {
    const key = `race-${stamp}`;
    const results = await Promise.all(
      Array.from({ length: 25 }, () => counters().hit(key, 60_000)),
    );
    expect(results.map((r) => r.hits).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 25 }, (_, i) => i + 1),
    );
    expect((await counters().get(key))?.hits).toBe(25);
  });

  it('locks an account after eight wrong passwords, even for the right password', async () => {
    await register('lockout');
    const guest = supertest(app);
    for (let i = 0; i < 8; i++) {
      const r = await guest
        .post('/api/auth/login')
        .send({ email: email('lockout'), password: 'Wrong-password-123' });
      expect(r.status).toBe(401);
    }
    const locked = await guest.post('/api/auth/login').send({ email: email('lockout'), password });
    expect(locked.status).toBe(429);
    expect(locked.body.error).toMatch(/Too many wrong passwords/);
    // The lock lives in the database, so every server instance sees it.
    expect((await counters().get(`fail:${email('lockout')}`))?.hits).toBe(8);
  });

  it('counts wrong current passwords on account forms towards the same lockout', async () => {
    const { agent } = await register('formlock');
    for (let i = 0; i < 8; i++) {
      const r = await agent
        .patch('/api/account/email')
        .send({ email: email('formlock-new'), password: 'Wrong-password-123' });
      expect(r.status).toBe(401);
    }
    const r = await agent
      .patch('/api/account/email')
      .send({ email: email('formlock-new'), password });
    expect(r.status).toBe(429);
  });

  it('refuses photos beyond the member’s storage allowance', async () => {
    const { agent } = await register('quota');
    const bird = await agent
      .post('/api/birds')
      .send({ name: 'Quota bird', ringNumber: `Q-${stamp}`, sex: 'MALE', speciesId });
    expect(bird.status).toBe(201);
    process.env.USER_STORAGE_MB = String(100 / (1024 * 1024)); // 100 bytes
    const first = await agent
      .post(`/api/media/birds/${bird.body.id}`)
      .attach('images', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(first.status).toBe(201);
    const second = await agent
      .post(`/api/media/birds/${bird.body.id}`)
      .attach('images', PNG, { filename: 'b.png', contentType: 'image/png' });
    expect(second.status).toBe(413);
    expect(second.body.error).toMatch(/allowance/);
  });

  it('deleting an account erases its private photos and anonymises its requests', async () => {
    const { agent, id } = await register('erase');
    const bird = await agent
      .post('/api/birds')
      .send({ name: 'Private bird', ringNumber: `E-${stamp}`, sex: 'FEMALE', speciesId });
    const upload = await agent
      .post(`/api/media/birds/${bird.body.id}`)
      .attach('images', PNG, { filename: 'p.png', contentType: 'image/png' });
    expect(upload.status).toBe(201);
    const fileName = (await prisma.birdImage.findFirstOrThrow({ where: { birdId: bird.body.id } }))
      .fileName;
    const request = await agent.post('/api/requests').send({ birdName: `Sec test ${stamp}` });
    expect(request.status).toBe(201);

    const removed = await agent.delete('/api/account').send({ password, confirm: 'DELETE' });
    expect(removed.status).toBe(200);
    expect(await prisma.storedFile.findUnique({ where: { key: fileName } })).toBeNull();
    const kept = await prisma.birdRequest.findUniqueOrThrow({ where: { id: request.body.id } });
    expect(kept.userId).toBeNull();
    expect(kept.contactEmail).toBeNull();
    expect(kept.contactName).toBeNull();
    expect(await prisma.user.findUnique({ where: { id } })).toBeNull();
  });

  it('an edit changes only the fields sent (defaults never reset a field)', async () => {
    const { agent } = await register('edit');
    const bird = await agent
      .post('/api/birds')
      .send({ name: 'Hen to edit', ringNumber: `H-${stamp}`, sex: 'FEMALE', speciesId });
    expect(bird.status).toBe(201);
    const edited = await agent.patch(`/api/birds/${bird.body.id}`).send({ name: 'Renamed hen' });
    expect(edited.status).toBe(200);
    expect(edited.body.name).toBe('Renamed hen');
    expect(edited.body.sex).toBe('FEMALE');
    expect(edited.body.ringNumber).toBe(`H-${stamp}`);
  });

  it('runs the cleanup job only with the cron secret', async () => {
    process.env.CRON_SECRET = 'test-cron-secret-value';
    await counters().hit(`expired-${stamp}`, 1);
    await new Promise((r) => setTimeout(r, 20));
    const guest = supertest(app);
    expect((await guest.get('/api/cron/sessions')).status).toBe(401);
    expect(
      (await guest.get('/api/cron/sessions').set('Authorization', 'Bearer wrong')).status,
    ).toBe(401);
    const ok = await guest
      .get('/api/cron/sessions')
      .set('Authorization', 'Bearer test-cron-secret-value');
    expect(ok.status).toBe(200);
    expect(ok.body.counters).toBeGreaterThanOrEqual(1);
    expect(await prisma.rateLimitCounter.findUnique({ where: { key: `expired-${stamp}` } })).toBe(
      null,
    );
  });
});

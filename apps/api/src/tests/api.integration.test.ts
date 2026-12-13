import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
// These tests are opt-in to avoid writing into a developer's normal database.
// Create a SEPARATE migrated Postgres test database and export TEST_DATABASE_URL before running.
const testDatabase = process.env.TEST_DATABASE_URL;
describe.skipIf(!testDatabase)('REST API integration (isolated database)', () => {
  let app: typeof import('../app.js').default;
  let prisma: typeof import('../lib/db.js').prisma;
  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabase;
    app = (await import('../app.js')).default;
    prisma = (await import('../lib/db.js')).prisma;
    // Rate-limit counters persist in the database; start each run with a clean slate.
    await prisma.rateLimitCounter.deleteMany();
  });
  afterAll(async () => {
    if (prisma) await prisma.$disconnect();
  });
  it('responds to health checks', async () => {
    const response = await supertest(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
  });
  it('does not leak protected admin stats', async () => {
    const response = await supertest(app).get('/api/admin/stats');
    expect(response.status).toBe(403);
  });
  it('rejects invalid registration payloads', async () => {
    const response = await supertest(app)
      .post('/api/auth/register')
      .send({ name: 'x', email: 'invalid', password: 'bad' });
    expect(response.status).toBe(400);
  });
});

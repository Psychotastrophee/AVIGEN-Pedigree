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
  it('lists filter choices from public birds only, once each', async () => {
    const tag = `filters-${Date.now()}`;
    const species = await prisma.species.create({
      data: { name: `${tag} species`, scientificName: `${tag} sp.` },
    });
    const base = { speciesId: species.id, name: tag };
    try {
      await prisma.bird.createMany({
        data: [
          {
            ...base,
            ringNumber: `${tag}-1`,
            country: 'Zedland',
            color: 'Zed blue',
            visibility: 'PUBLIC',
            verificationStatus: 'VERIFIED',
          },
          {
            ...base,
            ringNumber: `${tag}-2`,
            country: ' zedland ',
            color: 'Zed blue',
            visibility: 'PUBLIC',
            verificationStatus: 'VERIFIED',
          },
          {
            ...base,
            ringNumber: `${tag}-3`,
            country: 'Secretland',
            color: 'Secret red',
            visibility: 'PRIVATE',
            verificationStatus: 'PENDING',
          },
        ],
      });
      const response = await supertest(app).get('/api/birds/filters');
      expect(response.status).toBe(200);
      const zed = response.body.countries.filter((c: string) => c.toLowerCase() === 'zedland');
      expect(zed).toHaveLength(1);
      expect(response.body.colors).toContain('Zed blue');
      expect(response.body.countries).not.toContain('Secretland');
      expect(response.body.colors).not.toContain('Secret red');
    } finally {
      await prisma.bird.deleteMany({ where: { speciesId: species.id } });
      await prisma.species.delete({ where: { id: species.id } });
    }
  });
});

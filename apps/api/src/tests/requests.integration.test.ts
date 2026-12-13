import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
// Opt-in, like api.integration.test.ts: point TEST_DATABASE_URL at a SEPARATE migrated Postgres database.
// The tests create their own accounts and requests there and never touch the normal database.
const testDatabase = process.env.TEST_DATABASE_URL;
describe.skipIf(!testDatabase)('Bird requests and assistant (isolated database)', () => {
  let app: typeof import('../app.js').default;
  let prisma: typeof import('../lib/db.js').prisma;
  const stamp = Date.now();
  const password = 'Integration-Test-2026!';
  let breeder: ReturnType<typeof supertest.agent>;
  let admin: ReturnType<typeof supertest.agent>;

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabase;
    process.env.ASSISTANT_ENABLED = 'false';
    app = (await import('../app.js')).default;
    prisma = (await import('../lib/db.js')).prisma;
    // Rate-limit counters persist in the database; start each run with a clean slate.
    await prisma.rateLimitCounter.deleteMany();

    breeder = supertest.agent(app);
    const b = await breeder
      .post('/api/auth/register')
      .send({ name: 'Request Breeder', email: `breeder-${stamp}@example.test`, password });
    expect(b.status).toBe(201);

    admin = supertest.agent(app);
    const a = await admin
      .post('/api/auth/register')
      .send({ name: 'Request Admin', email: `admin-${stamp}@example.test`, password });
    expect(a.status).toBe(201);
    await prisma.user.update({ where: { id: a.body.user.id }, data: { role: 'ADMIN' } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.birdRequest.deleteMany({ where: { birdName: { contains: String(stamp) } } });
    await prisma.$disconnect();
  });

  it('asks guests for an email address', async () => {
    const response = await supertest(app)
      .post('/api/requests')
      .send({ birdName: `Guest Bird ${stamp}` });
    expect(response.status).toBe(400);
  });

  it('rejects an invalid guest email', async () => {
    const response = await supertest(app)
      .post('/api/requests')
      .send({ birdName: `Guest Bird ${stamp}`, contactEmail: 'not-an-email' });
    expect(response.status).toBe(400);
  });

  it('accepts a guest request with an email', async () => {
    const response = await supertest(app)
      .post('/api/requests')
      .send({
        birdName: `Guest Bird ${stamp}`,
        contactEmail: 'guest@example.test',
        ringNumber: '',
      });
    expect(response.status).toBe(201);
    expect(response.body.status).toBe('OPEN');
  });

  it('records a signed-in request once and lists it for its owner', async () => {
    const body = { birdName: `Member Bird ${stamp}`, ringNumber: 'BE 26-0000001' };
    const first = await breeder.post('/api/requests').send(body);
    expect(first.status).toBe(201);
    const again = await breeder.post('/api/requests').send(body);
    expect(again.status).toBe(200);
    expect(again.body.duplicate).toBe(true);
    expect(again.body.id).toBe(first.body.id);

    const mine = await breeder.get('/api/requests/mine');
    expect(mine.status).toBe(200);
    expect(mine.body.items.filter((r: { id: string }) => r.id === first.body.id)).toHaveLength(1);
  });

  it('requires sign-in to list your own requests', async () => {
    const response = await supertest(app).get('/api/requests/mine');
    expect(response.status).toBe(401);
  });

  it('keeps the request inbox for administrators', async () => {
    expect((await breeder.get('/api/admin/requests')).status).toBe(403);
    const inbox = await admin.get('/api/admin/requests?status=OPEN');
    expect(inbox.status).toBe(200);
    const mine = inbox.body.items.find(
      (r: { birdName: string }) => r.birdName === `Member Bird ${stamp}`,
    );
    expect(mine?.user?.name).toBe('Request Breeder');
  });

  it('lets an administrator update a request and shows the note to the requester', async () => {
    const [request] = (await breeder.get('/api/requests/mine')).body.items;
    expect((await breeder.patch(`/api/admin/requests/${request.id}`).send({})).status).toBe(403);

    const updated = await admin
      .patch(`/api/admin/requests/${request.id}`)
      .send({ status: 'IN_REVIEW', adminNote: 'Looking for the pedigree.' });
    expect(updated.status).toBe(200);

    const mine = await breeder.get('/api/requests/mine');
    const seen = mine.body.items.find((r: { id: string }) => r.id === request.id);
    expect(seen.status).toBe('IN_REVIEW');
    expect(seen.adminNote).toBe('Looking for the pedigree.');

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'BIRD_REQUEST_UPDATED', entityId: request.id },
    });
    expect(audit).not.toBeNull();
    expect(
      (await admin.patch(`/api/admin/requests/${request.id}`).send({ status: 'LOST' })).status,
    ).toBe(400);
  });

  it('reports the assistant as off and refuses chats without credentials', async () => {
    const status = await supertest(app).get('/api/assistant/status');
    expect(status.body).toEqual({ enabled: false });
    const chat = await supertest(app)
      .post('/api/assistant/chat')
      .send({ messages: [{ role: 'user', content: 'Hello' }] });
    expect(chat.status).toBe(503);
  });

  it('rejects requests from another site', async () => {
    const response = await supertest(app)
      .post('/api/requests')
      .set('Origin', 'https://evil.example')
      .send({ birdName: `Cross Site ${stamp}`, contactEmail: 'x@example.test' });
    expect(response.status).toBe(403);
  });

  it('caps each person at ten new requests a day, on the assistant path too', async () => {
    // The per-connection limit stops HTTP floods first, so call the shared function directly,
    // as the assistant does.
    const { createBirdRequest } = await import('../routes/requests.js');
    const guest = { contactEmail: `flood-${stamp}@example.test` };
    let created = 0;
    let refused: unknown;
    for (let i = 0; i < 11; i++) {
      try {
        await createBirdRequest(
          { birdName: `Flood ${i} ${stamp}`, ...guest },
          undefined,
          'ASSISTANT',
        );
        created += 1;
      } catch (err) {
        refused = err;
        break;
      }
    }
    expect(created).toBe(10);
    expect(refused).toMatchObject({ status: 429 });
  });
});

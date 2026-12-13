import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
// Opt-in, like the other integration tests: point TEST_DATABASE_URL at a SEPARATE
// migrated Postgres database. These tests create and delete their own accounts there.
const testDatabase = process.env.TEST_DATABASE_URL;

// A 1×1 PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe.skipIf(!testDatabase)('Profile management and admin access (isolated database)', () => {
  let app: typeof import('../app.js').default;
  let prisma: typeof import('../lib/db.js').prisma;
  const stamp = Date.now();
  const password = 'Integration-Test-2026!';
  const email = (who: string) => `${who}-${stamp}@example.test`;
  let client: ReturnType<typeof supertest.agent>;
  let clientId: string;
  let other: ReturnType<typeof supertest.agent>;
  let admin: ReturnType<typeof supertest.agent>;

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
    // Rate-limit counters persist in the database; start each run with a clean slate.
    await prisma.rateLimitCounter.deleteMany();
    ({ agent: client, id: clientId } = await register('client'));
    ({ agent: other } = await register('other'));
    const a = await register('admin');
    await prisma.user.update({ where: { id: a.id }, data: { role: 'ADMIN' } });
    admin = supertest.agent(app);
    expect(
      (await admin.post('/api/auth/staff-login').send({ email: email('admin'), password })).status,
    ).toBe(200);
    // Every staff sign-in is recorded in the audit log.
    expect(
      await prisma.auditLog.count({ where: { action: 'STAFF_SIGNED_IN', actorId: a.id } }),
    ).toBe(1);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { email: { endsWith: `-${stamp}@example.test` } } });
    await prisma.$disconnect();
  });

  describe('admin portal is for administrators only', () => {
    it('refuses clients on every admin endpoint', async () => {
      for (const path of ['/api/admin/stats', '/api/admin/users', '/api/admin/audit']) {
        expect((await client.get(path)).status).toBe(403);
      }
      expect(
        (await client.patch(`/api/admin/users/${clientId}/role`).send({ role: 'ADMIN' })).status,
      ).toBe(403);
    });
    it('refuses signed-out visitors', async () => {
      expect((await supertest(app).get('/api/admin/stats')).status).toBe(403);
    });
    it('lets administrators in', async () => {
      expect((await admin.get('/api/admin/stats')).status).toBe(200);
    });
    it('keeps administrators out of the public sign-in form', async () => {
      const r = await supertest(app)
        .post('/api/auth/login')
        .send({ email: email('admin'), password });
      expect(r.status).toBe(401);
    });
  });

  describe('profile', () => {
    it('needs a signed-in user', async () => {
      expect((await supertest(app).get('/api/account')).status).toBe(401);
    });

    it('saves profile details and never the role', async () => {
      const r = await client.patch('/api/account/profile').send({
        name: '  Test Client  ',
        loftName: 'Hillside Lofts',
        location: 'Ghent, Belgium',
        website: 'example.com',
        bio: '',
        role: 'ADMIN',
      });
      expect(r.status).toBe(200);
      expect(r.body.user).toMatchObject({
        name: 'Test Client',
        loftName: 'Hillside Lofts',
        website: 'https://example.com',
        bio: null,
        role: 'USER',
      });
      const me = await client.get('/api/account');
      expect(me.body.user.role).toBe('USER');
      expect(me.body.stats).toMatchObject({ birds: 0, pairs: 0 });
    });

    it('rejects a bad website and a too-short name', async () => {
      expect(
        (await client.patch('/api/account/profile').send({ name: 'Test', website: 'http://' }))
          .status,
      ).toBe(400);
      expect((await client.patch('/api/account/profile').send({ name: 'x' })).status).toBe(400);
    });
  });

  describe('profile photo', () => {
    it('rejects a file that is not really an image', async () => {
      const r = await client
        .put('/api/account/avatar')
        .attach('avatar', Buffer.from('not an image'), {
          filename: 'a.png',
          contentType: 'image/png',
        });
      expect(r.status).toBe(400);
    });

    it('uploads, shows the photo to its owner and admins only, then removes it', async () => {
      const up = await client
        .put('/api/account/avatar')
        .attach('avatar', PNG, { filename: 'a.png', contentType: 'image/png' });
      expect(up.status).toBe(200);
      const url: string = up.body.user.avatarUrl;
      expect(url).toMatch(new RegExp(`^/api/account/avatar/${clientId}\\?v=\\d+$`));

      expect((await client.get(url)).status).toBe(200);
      expect((await admin.get(url)).status).toBe(200);
      expect((await other.get(url)).status).toBe(404);
      expect((await supertest(app).get(url)).status).toBe(401);

      const removed = await client.delete('/api/account/avatar');
      expect(removed.body.user.avatarUrl).toBeNull();
      expect((await client.get(url)).status).toBe(404);
    });
  });

  describe('email and password', () => {
    it('needs the current password to change email, and refuses a taken one', async () => {
      expect(
        (
          await client
            .patch('/api/account/email')
            .send({ email: email('client2'), password: 'wrong-password' })
        ).status,
      ).toBe(401);
      expect(
        (await client.patch('/api/account/email').send({ email: email('other'), password })).status,
      ).toBe(409);
      const ok = await client
        .patch('/api/account/email')
        .send({ email: email('client2'), password });
      expect(ok.status).toBe(200);
      expect(ok.body.user.email).toBe(email('client2'));
    });

    it('changes the password and signs out the other devices only', async () => {
      const laptop = supertest.agent(app);
      await laptop.post('/api/auth/login').send({ email: email('client2'), password });
      expect((await laptop.get('/api/account')).status).toBe(200);

      const sessions = await client.get('/api/account/sessions');
      expect(sessions.body.items.length).toBeGreaterThanOrEqual(2);
      expect(sessions.body.items.filter((s: { current: boolean }) => s.current)).toHaveLength(1);

      expect(
        (
          await client
            .patch('/api/account/password')
            .send({ currentPassword: 'wrong-password', newPassword: 'Another-Password-1' })
        ).status,
      ).toBe(401);
      const changed = await client
        .patch('/api/account/password')
        .send({ currentPassword: password, newPassword: 'Another-Password-1' });
      expect(changed.status).toBe(200);
      expect((await laptop.get('/api/account')).status).toBe(401);
      expect((await client.get('/api/account')).status).toBe(200);
      const login = await supertest(app)
        .post('/api/auth/login')
        .send({ email: email('client2'), password: 'Another-Password-1' });
      expect(login.status).toBe(200);
    });

    it('signs out one device, then all the others', async () => {
      const list = await client.get('/api/account/sessions');
      const another = list.body.items.find((s: { current: boolean }) => !s.current);
      expect(another).toBeTruthy();
      expect((await client.delete(`/api/account/sessions/${another.id}`)).status).toBe(200);
      // Someone else's session id cannot be used.
      const theirs = (await other.get('/api/account/sessions')).body.items[0];
      expect((await client.delete(`/api/account/sessions/${theirs.id}`)).status).toBe(404);
      const out = await client.post('/api/account/sessions/sign-out-others').send({});
      expect(out.status).toBe(200);
      expect((await client.get('/api/account/sessions')).body.items).toHaveLength(1);
    });
  });

  describe('data export and deletion', () => {
    it('exports the account without the password hash', async () => {
      const r = await client.get('/api/account/export');
      expect(r.status).toBe(200);
      expect(r.headers['content-disposition']).toMatch(/attachment; filename="avigen-account-/);
      expect(r.body.profile.email).toBe(email('client2'));
      expect(JSON.stringify(r.body)).not.toMatch(/passwordHash|scrypt:/);
    });

    it('deletes the account only with the password and the word DELETE', async () => {
      expect(
        (
          await client
            .delete('/api/account')
            .send({ password: 'Another-Password-1', confirm: 'delete' })
        ).status,
      ).toBe(400);
      expect(
        (await client.delete('/api/account').send({ password: 'wrong', confirm: 'DELETE' })).status,
      ).toBe(401);
      const gone = await client
        .delete('/api/account')
        .send({ password: 'Another-Password-1', confirm: 'DELETE' });
      expect(gone.status).toBe(200);
      expect((await client.get('/api/account')).status).toBe(401);
      expect(await prisma.user.findUnique({ where: { id: clientId } })).toBeNull();
    });
  });
});

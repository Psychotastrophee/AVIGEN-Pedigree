import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { route, HttpError } from '../lib/http.js';
import {
  passwordHash,
  verifyPassword,
  issueSession,
  clearSession,
  publicUser,
  requireUser,
  DUMMY_HASH,
} from '../lib/auth.js';
import {
  assertNotLocked,
  assertStrongPassword,
  accountRef,
  securityEvent,
  clearFailures,
  recordFailure,
  sharedLimit,
} from '../lib/security.js';
import { assertNotBreached } from '../lib/breached.js';
const router = Router();
const schema = z.object({
  email: z
    .string()
    .email()
    .max(180)
    .transform((x) => x.trim().toLowerCase()),
  password: z.string().min(1).max(160),
});
const limit = sharedLimit('auth', {
  windowMs: 15 * 60 * 1000,
  limit: 15,
  message: 'Too many attempts. Try again later.',
});
router.post(
  '/register',
  limit,
  route(async (req, res) => {
    const data = schema.extend({ name: z.string().trim().min(2).max(90) }).parse(req.body);
    assertStrongPassword(data.password, data.email);
    await assertNotBreached(data.password);
    if (await prisma.user.findUnique({ where: { email: data.email } }))
      throw new HttpError(409, 'Email already registered.');
    const user = await prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        passwordHash: await passwordHash(data.password),
        role: 'USER',
      },
    });
    await issueSession(req, res, user.id);
    res.status(201).json({ user: publicUser(user) });
  }),
);
router.post(
  '/login',
  limit,
  route(async (req, res) => {
    const data = schema.extend({ password: z.string().min(1).max(160) }).parse(req.body);
    await assertNotLocked(data.email);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    // Always run the password check, so the response time doesn't reveal whether the email exists.
    const ok = await verifyPassword(data.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || user.role === 'ADMIN') {
      await recordFailure(data.email);
      throw new HttpError(401, 'Invalid public-account credentials.');
    }
    await clearFailures(data.email);
    await issueSession(req, res, user.id);
    res.json({ user: publicUser(user) });
  }),
);
router.post(
  '/staff-login',
  limit,
  route(async (req, res) => {
    const data = schema.extend({ password: z.string().min(1).max(160) }).parse(req.body);
    await assertNotLocked(data.email);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    const ok = await verifyPassword(data.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || user.role !== 'ADMIN') {
      await recordFailure(data.email);
      if (user?.role === 'ADMIN')
        securityEvent('staff_sign_in_failed', { account: accountRef(data.email) });
      throw new HttpError(401, 'Invalid administrator credentials.');
    }
    await clearFailures(data.email);
    await issueSession(req, res, user.id);
    // Staff sign-ins go in the audit log, so an unexpected one can be spotted.
    await prisma.auditLog.create({
      data: { actorId: user.id, action: 'STAFF_SIGNED_IN', entityType: 'User', entityId: user.id },
    });
    res.json({ user: publicUser(user) });
  }),
);
router.post(
  '/logout',
  route(async (req, res) => {
    await clearSession(req, res);
    res.json({ ok: true });
  }),
);
router.get(
  '/me',
  route(async (req, res) => {
    res.json({ user: req.authUser ?? null });
  }),
);
router.get(
  '/sessions',
  requireUser,
  route(async (req, res) => {
    const total = await prisma.session.count({
      where: { userId: req.authUser!.id, expiresAt: { gt: new Date() } },
    });
    res.json({ activeSessions: total });
  }),
);
export default router;

import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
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
  clearFailures,
  recordFailure,
} from '../lib/security.js';
const router = Router();
const schema = z.object({
  email: z
    .string()
    .email()
    .max(180)
    .transform((x) => x.trim().toLowerCase()),
  password: z.string().min(10).max(160),
});
const limit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again later.' },
});
router.post(
  '/register',
  limit,
  route(async (req, res) => {
    const data = schema.extend({ name: z.string().trim().min(2).max(90) }).parse(req.body);
    assertStrongPassword(data.password, data.email);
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
    assertNotLocked(data.email);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    // Always run the password check, so the response time doesn't reveal whether the email exists.
    const ok = await verifyPassword(data.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || user.role === 'ADMIN') {
      recordFailure(data.email);
      throw new HttpError(401, 'Invalid public-account credentials.');
    }
    clearFailures(data.email);
    await issueSession(req, res, user.id);
    res.json({ user: publicUser(user) });
  }),
);
router.post(
  '/staff-login',
  limit,
  route(async (req, res) => {
    const data = schema.extend({ password: z.string().min(1).max(160) }).parse(req.body);
    assertNotLocked(data.email);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    const ok = await verifyPassword(data.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || user.role !== 'ADMIN') {
      recordFailure(data.email);
      throw new HttpError(401, 'Invalid administrator credentials.');
    }
    clearFailures(data.email);
    await issueSession(req, res, user.id);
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

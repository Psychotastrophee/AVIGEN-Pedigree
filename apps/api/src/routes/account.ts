import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/db.js';
import { route, HttpError } from '../lib/http.js';
import {
  clearSession,
  passwordHash,
  publicUser,
  requireUser,
  verifyPassword,
} from '../lib/auth.js';
import {
  assertNotLocked,
  assertStrongPassword,
  clearFailures,
  recordFailure,
  sharedLimit,
} from '../lib/security.js';
import { ImageMetadataError, stripImageMetadata } from '../lib/imageMetadata.js';
import { deleteFiles, putFile, sendFile } from '../lib/storage.js';
import { assertStorageRoom } from '../lib/quotas.js';
import { assertNotBreached } from '../lib/breached.js';

/**
 * The signed-in person's own account: profile, photo, email, password,
 * signed-in devices, data export and deletion. Every route acts on
 * req.authUser only, so nobody can change another person's account here,
 * and the role can never be changed here (only administrators can, in /api/admin).
 */
const router = Router();

const TYPES: Record<string, { ext: string; check: (b: Buffer) => boolean }> = {
  'image/png': {
    ext: '.png',
    check: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  'image/jpeg': { ext: '.jpg', check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/webp': {
    ext: '.webp',
    check: (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  },
};
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype in TYPES),
});

// Password-protected changes get the same brute-force limit as signing in.
const sensitive = sharedLimit('account', {
  windowMs: 15 * 60 * 1000,
  limit: 15,
  message: 'Too many attempts. Try again later.',
});

/**
 * Checks the account's own password before a sensitive change. Wrong guesses
 * count towards the same lockout as signing in, so a stolen session can't be
 * used to guess the password here instead.
 */
async function confirmPassword(user: { email: string; passwordHash: string }, password: string) {
  await assertNotLocked(user.email);
  if (!(await verifyPassword(password, user.passwordHash))) {
    await recordFailure(user.email);
    throw new HttpError(401, 'Your current password is not correct.');
  }
  await clearFailures(user.email);
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullish();

const profileInput = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters.').max(90),
  loftName: optionalText(120),
  location: optionalText(120),
  bio: optionalText(600),
  website: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === '' ? null : /^https?:\/\//i.test(v) ? v : `https://${v}`))
    .refine((v) => v === null || URL.canParse(v), 'Enter a valid web address.')
    .nullish(),
});

async function removeAvatarFile(file: string | null | undefined) {
  await deleteFiles([file]);
}

async function me(id: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(401, 'Please sign in.');
  return user;
}

/** Profile photos are shown to their owner and to administrators only. */
router.get(
  '/avatar/:id',
  requireUser,
  route(async (req, res) => {
    const viewer = req.authUser!;
    if (viewer.id !== req.params.id && viewer.role !== 'ADMIN')
      throw new HttpError(404, 'Photo not found.');
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user?.avatarFile) throw new HttpError(404, 'Photo not found.');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    await sendFile(res, user.avatarFile);
  }),
);

router.use(requireUser);

router.get(
  '/',
  route(async (req, res) => {
    const id = req.authUser!.id;
    const [user, birds, published, pending, collections, pairs, simulations, requests] =
      await Promise.all([
        me(id),
        prisma.bird.count({ where: { ownerId: id } }),
        prisma.bird.count({ where: { ownerId: id, verificationStatus: 'VERIFIED' } }),
        prisma.bird.count({ where: { ownerId: id, verificationStatus: 'PENDING' } }),
        prisma.collection.count({ where: { ownerId: id } }),
        prisma.breedingPair.count({ where: { ownerId: id } }),
        prisma.simulation.count({ where: { ownerId: id } }),
        prisma.birdRequest.count({ where: { userId: id } }),
      ]);
    res.json({
      user: publicUser(user),
      stats: { birds, published, pending, collections, pairs, simulations, requests },
    });
  }),
);

router.patch(
  '/profile',
  route(async (req, res) => {
    const data = profileInput.parse(req.body);
    const user = await prisma.user.update({ where: { id: req.authUser!.id }, data });
    res.json({ user: publicUser(user) });
  }),
);

router.put(
  '/avatar',
  upload.single('avatar'),
  route(async (req, res) => {
    const file = req.file;
    const type = file && TYPES[file.mimetype];
    if (!file || !type) throw new HttpError(400, 'Choose a PNG, JPEG or WebP image up to 2 MB.');
    if (!type.check(file.buffer)) throw new HttpError(400, 'That file is not a valid image.');
    // Remove hidden metadata (GPS position, camera, dates) before storing it.
    let clean: Buffer;
    try {
      clean = stripImageMetadata(file.buffer, file.mimetype);
    } catch (err) {
      if (err instanceof ImageMetadataError)
        throw new HttpError(400, 'That photo could not be read. Try saving it again.');
      throw err;
    }
    const current = await me(req.authUser!.id);
    await assertStorageRoom(current.id, clean.length);
    const name = randomUUID() + type.ext;
    await putFile(name, file.mimetype, clean);
    const user = await prisma.user.update({
      where: { id: current.id },
      data: { avatarFile: name },
    });
    await removeAvatarFile(current.avatarFile);
    res.json({ user: publicUser(user) });
  }),
);

router.delete(
  '/avatar',
  route(async (req, res) => {
    const current = await me(req.authUser!.id);
    const user = await prisma.user.update({
      where: { id: current.id },
      data: { avatarFile: null },
    });
    await removeAvatarFile(current.avatarFile);
    res.json({ user: publicUser(user) });
  }),
);

router.patch(
  '/email',
  sensitive,
  route(async (req, res) => {
    const data = z
      .object({
        email: z
          .string()
          .email('Enter a valid email address.')
          .max(180)
          .transform((x) => x.trim().toLowerCase()),
        password: z.string().min(1).max(160),
      })
      .parse(req.body);
    const current = await me(req.authUser!.id);
    await confirmPassword(current, data.password);
    if (data.email === current.email) throw new HttpError(400, 'That is already your email.');
    if (await prisma.user.findUnique({ where: { email: data.email } }))
      throw new HttpError(409, 'Another account already uses that email.');
    const [user] = await prisma.$transaction([
      prisma.user.update({ where: { id: current.id }, data: { email: data.email } }),
      // Like a password change, a new sign-in email signs out every other device.
      prisma.session.deleteMany({ where: { userId: current.id, id: { not: req.sessionId } } }),
    ]);
    res.json({ user: publicUser(user) });
  }),
);

router.patch(
  '/password',
  sensitive,
  route(async (req, res) => {
    const data = z
      .object({
        currentPassword: z.string().min(1).max(160),
        newPassword: z.string().min(1).max(160),
      })
      .parse(req.body);
    const current = await me(req.authUser!.id);
    assertStrongPassword(data.newPassword, current.email);
    await confirmPassword(current, data.currentPassword);
    await assertNotBreached(data.newPassword);
    if (data.currentPassword === data.newPassword)
      throw new HttpError(400, 'Choose a password you have not used here.');
    await prisma.$transaction([
      prisma.user.update({
        where: { id: current.id },
        data: { passwordHash: await passwordHash(data.newPassword) },
      }),
      // A new password signs out every other device; this one stays signed in.
      prisma.session.deleteMany({ where: { userId: current.id, id: { not: req.sessionId } } }),
    ]);
    res.json({ ok: true });
  }),
);

router.get(
  '/sessions',
  route(async (req, res) => {
    const sessions = await prisma.session.findMany({
      where: { userId: req.authUser!.id, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: 'desc' },
      select: { id: true, userAgent: true, createdAt: true, lastSeenAt: true, expiresAt: true },
    });
    res.json({ items: sessions.map((s) => ({ ...s, current: s.id === req.sessionId })) });
  }),
);

router.delete(
  '/sessions/:id',
  route(async (req, res) => {
    if (req.params.id === req.sessionId) {
      await clearSession(req, res);
      return res.json({ ok: true, signedOut: true });
    }
    const { count } = await prisma.session.deleteMany({
      where: { id: req.params.id, userId: req.authUser!.id },
    });
    if (!count) throw new HttpError(404, 'That device is already signed out.');
    res.json({ ok: true });
  }),
);

router.post(
  '/sessions/sign-out-others',
  route(async (req, res) => {
    const { count } = await prisma.session.deleteMany({
      where: { userId: req.authUser!.id, id: { not: req.sessionId } },
    });
    res.json({ ok: true, count });
  }),
);

/** Everything the account holds, as one JSON file. */
router.get(
  '/export',
  route(async (req, res) => {
    const id = req.authUser!.id;
    const [user, birds, collections, pairs, simulations, requests] = await Promise.all([
      me(id),
      prisma.bird.findMany({
        where: { ownerId: id },
        include: {
          raceResults: true,
          genotypes: true,
          images: { select: { alt: true, createdAt: true } },
        },
      }),
      prisma.collection.findMany({ where: { ownerId: id }, include: { birds: true } }),
      prisma.breedingPair.findMany({
        where: { ownerId: id },
        include: { clutches: { include: { offspring: true } } },
      }),
      prisma.simulation.findMany({ where: { ownerId: id } }),
      prisma.birdRequest.findMany({ where: { userId: id } }),
    ]);
    const { passwordHash: _secret, avatarFile: _file, ...profile } = user;
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="avigen-account-${new Date().toISOString().slice(0, 10)}.json"`,
    );
    res.json({
      exportedAt: new Date().toISOString(),
      profile,
      birds,
      collections,
      breedingPairs: pairs,
      simulations,
      birdRequests: requests,
    });
  }),
);

router.delete(
  '/',
  sensitive,
  route(async (req, res) => {
    const data = z
      .object({ password: z.string().min(1).max(160), confirm: z.literal('DELETE') })
      .parse(req.body);
    const current = await me(req.authUser!.id);
    await confirmPassword(current, data.password);
    if (current.role === 'ADMIN' && (await prisma.user.count({ where: { role: 'ADMIN' } })) <= 1)
      throw new HttpError(
        400,
        'You are the only administrator. Appoint another administrator before deleting this account.',
      );
    // Published records stay in the public directory without an owner;
    // anything private or unreviewed is removed with the account, photos included.
    const removedBirds = {
      ownerId: current.id,
      NOT: { verificationStatus: 'VERIFIED' as const, visibility: 'PUBLIC' as const },
    };
    const photos = await prisma.birdImage.findMany({
      where: { bird: removedBirds },
      select: { fileName: true },
    });
    await prisma.$transaction(async (tx) => {
      // Pairs (with their clutches) go first: they hold references to the birds.
      await tx.breedingPair.deleteMany({ where: { ownerId: current.id } });
      await tx.bird.deleteMany({ where: removedBirds });
      // Requests stay for the team's records, but no longer say who sent them.
      await tx.birdRequest.updateMany({
        where: { userId: current.id },
        data: { contactName: null, contactEmail: null },
      });
      await tx.auditLog.create({
        data: {
          actorId: null,
          action: 'ACCOUNT_DELETED',
          entityType: 'User',
          entityId: current.id,
          details: { role: current.role },
        },
      });
      await tx.user.delete({ where: { id: current.id } });
    });
    await deleteFiles([current.avatarFile, ...photos.map((p) => p.fileName)]);
    await clearSession(req, res);
    res.json({ ok: true });
  }),
);

export default router;

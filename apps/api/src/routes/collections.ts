import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { HttpError, route } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { assertBelow, RECORD_LIMITS } from '../lib/quotas.js';
import { redactBird, safeBird } from './birds.js';
const router = Router();
router.use(requireUser);
router.get(
  '/',
  route(async (req, res) => {
    const collections = await prisma.collection.findMany({
      where: { ownerId: req.authUser!.id },
      include: {
        birds: {
          include: {
            bird: { include: { images: { select: { id: true, alt: true, isPrimary: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    // A bird can stop being public after it was collected; only show what the
    // visitor may still see, without owner-only fields.
    const viewer = req.authUser;
    res.json({
      items: collections.map((c) => ({
        ...c,
        birds: c.birds
          .filter((entry) => safeBird(viewer, entry.bird))
          .map((entry) => ({ ...entry, bird: redactBird(viewer, entry.bird) })),
      })),
    });
  }),
);
router.post(
  '/',
  route(async (req, res) => {
    const data = z
      .object({ name: z.string().min(2).max(90), description: z.string().max(1000).optional() })
      .parse(req.body);
    assertBelow(
      await prisma.collection.count({ where: { ownerId: req.authUser!.id } }),
      RECORD_LIMITS.collections,
      'collections',
    );
    const collection = await prisma.collection.create({
      data: { ...data, ownerId: req.authUser!.id },
    });
    res.status(201).json(collection);
  }),
);
router.patch(
  '/:id',
  route(async (req, res) => {
    const data = z
      .object({
        name: z.string().min(2).max(90).optional(),
        description: z.string().max(1000).nullish(),
      })
      .parse(req.body);
    const r = await prisma.collection.updateMany({
      where: { id: req.params.id, ownerId: req.authUser!.id },
      data,
    });
    if (!r.count) throw new HttpError(404, 'Collection not found.');
    res.json({ ok: true });
  }),
);
router.delete(
  '/:id',
  route(async (req, res) => {
    const r = await prisma.collection.deleteMany({
      where: { id: req.params.id, ownerId: req.authUser!.id },
    });
    if (!r.count) throw new HttpError(404, 'Collection not found.');
    res.json({ ok: true });
  }),
);
router.post(
  '/:id/birds',
  route(async (req, res) => {
    const { birdId } = z.object({ birdId: z.string().min(1) }).parse(req.body);
    const [collection, bird] = await Promise.all([
      prisma.collection.findFirst({ where: { id: req.params.id, ownerId: req.authUser!.id } }),
      prisma.bird.findUnique({ where: { id: birdId } }),
    ]);
    if (!collection) throw new HttpError(404, 'Collection not found.');
    if (
      !bird ||
      !(
        bird.ownerId === req.authUser!.id ||
        (bird.visibility === 'PUBLIC' && bird.verificationStatus === 'VERIFIED')
      )
    )
      throw new HttpError(403, 'This bird cannot be added to your collection.');
    await prisma.collectionBird.upsert({
      where: { collectionId_birdId: { collectionId: collection.id, birdId } },
      create: { collectionId: collection.id, birdId },
      update: {},
    });
    res.json({ ok: true });
  }),
);
router.delete(
  '/:id/birds/:birdId',
  route(async (req, res) => {
    const collection = await prisma.collection.findFirst({
      where: { id: req.params.id, ownerId: req.authUser!.id },
    });
    if (!collection) throw new HttpError(404, 'Collection not found.');
    await prisma.collectionBird.deleteMany({
      where: { collectionId: collection.id, birdId: req.params.birdId },
    });
    res.json({ ok: true });
  }),
);
export default router;

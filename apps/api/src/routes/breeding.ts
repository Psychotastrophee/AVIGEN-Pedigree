import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { requireUser } from '../lib/auth.js';
import { route, HttpError } from '../lib/http.js';
import { assertBelow, RECORD_LIMITS } from '../lib/quotas.js';
const router = Router();
router.use(requireUser);
router.get(
  '/pairs',
  route(async (req, res) => {
    const items = await prisma.breedingPair.findMany({
      where: { ownerId: req.authUser!.id },
      include: {
        sire: { select: { id: true, name: true, ringNumber: true } },
        dam: { select: { id: true, name: true, ringNumber: true } },
        clutches: { include: { offspring: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items });
  }),
);
router.post(
  '/pairs',
  route(async (req, res) => {
    const data = z
      .object({
        name: z.string().max(100).optional(),
        sireId: z.string(),
        damId: z.string(),
        notes: z.string().max(1000).optional(),
      })
      .parse(req.body);
    if (data.sireId === data.damId)
      throw new HttpError(400, 'Sire and dam must be different birds.');
    assertBelow(
      await prisma.breedingPair.count({ where: { ownerId: req.authUser!.id } }),
      RECORD_LIMITS.breedingPairs,
      'breeding pairs',
    );
    const birds = await prisma.bird.findMany({ where: { id: { in: [data.sireId, data.damId] } } });
    if (birds.length !== 2) throw new HttpError(400, 'Both birds must exist.');
    for (const b of birds) {
      if (
        b.ownerId !== req.authUser!.id &&
        !(b.visibility === 'PUBLIC' && b.verificationStatus === 'VERIFIED')
      )
        throw new HttpError(403, 'Selected bird is not accessible.');
    }
    if (
      birds.find((b) => b.id === data.sireId)?.sex !== 'MALE' ||
      birds.find((b) => b.id === data.damId)?.sex !== 'FEMALE'
    )
      throw new HttpError(400, 'Sire must be male and dam female.');
    if (birds[0].speciesId !== birds[1].speciesId)
      throw new HttpError(400, 'This application only permits same-species breeding records.');
    const pair = await prisma.breedingPair.create({ data: { ...data, ownerId: req.authUser!.id } });
    res.status(201).json(pair);
  }),
);
router.post(
  '/pairs/:id/clutches',
  route(async (req, res) => {
    const pair = await prisma.breedingPair.findFirst({
      where: { id: req.params.id, ownerId: req.authUser!.id },
    });
    if (!pair) throw new HttpError(404, 'Pair not found.');
    const data = z
      .object({
        eggs: z.number().int().min(0).max(100).default(0),
        hatched: z.number().int().min(0).max(100).default(0),
        laidAt: z.string().datetime().nullish(),
        notes: z.string().max(1000).optional(),
      })
      .parse(req.body);
    if (data.hatched > data.eggs) throw new HttpError(400, 'Hatched cannot exceed eggs.');
    const result = await prisma.clutch.create({
      data: {
        pairId: pair.id,
        eggs: data.eggs,
        hatched: data.hatched,
        laidAt: data.laidAt ? new Date(data.laidAt) : null,
        notes: data.notes,
        status: data.hatched > 0 ? 'HATCHED' : data.eggs > 0 ? 'LAID' : 'PLANNED',
      },
    });
    res.status(201).json(result);
  }),
);
router.patch(
  '/clutches/:id',
  route(async (req, res) => {
    const clutch = await prisma.clutch.findFirst({
      where: { id: req.params.id, pair: { ownerId: req.authUser!.id } },
    });
    if (!clutch) throw new HttpError(404, 'Clutch not found.');
    const data = z
      .object({
        eggs: z.number().int().min(0).max(100).optional(),
        hatched: z.number().int().min(0).max(100).optional(),
        status: z.enum(['PLANNED', 'LAID', 'HATCHED', 'CLOSED']).optional(),
        notes: z.string().max(1000).optional(),
      })
      .parse(req.body);
    if ((data.hatched ?? clutch.hatched) > (data.eggs ?? clutch.eggs))
      throw new HttpError(400, 'Hatched cannot exceed eggs.');
    res.json(await prisma.clutch.update({ where: { id: clutch.id }, data }));
  }),
);
router.post(
  '/clutches/:id/offspring',
  route(async (req, res) => {
    const clutch = await prisma.clutch.findFirst({
      where: { id: req.params.id, pair: { ownerId: req.authUser!.id } },
      include: { pair: true },
    });
    if (!clutch) throw new HttpError(404, 'Clutch not found.');
    const { birdId } = z.object({ birdId: z.string() }).parse(req.body);
    const bird = await prisma.bird.findUnique({ where: { id: birdId } });
    if (!bird || bird.ownerId !== req.authUser!.id)
      throw new HttpError(403, 'Offspring must be a bird in your inventory.');
    if (bird.fatherId !== clutch.pair.sireId || bird.motherId !== clutch.pair.damId)
      throw new HttpError(400, 'Bird parent IDs must match this breeding pair.');
    await prisma.offspring.upsert({
      where: { clutchId_birdId: { clutchId: clutch.id, birdId } },
      create: { clutchId: clutch.id, birdId },
      update: {},
    });
    res.json({ ok: true });
  }),
);
export default router;

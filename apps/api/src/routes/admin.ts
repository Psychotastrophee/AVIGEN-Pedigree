import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { avatarUrl, requireAdmin } from '../lib/auth.js';
import { route, HttpError, numberParam } from '../lib/http.js';
const router = Router();
router.use(requireAdmin);
router.get(
  '/stats',
  route(async (_req, res) => {
    const [birds, publicBirds, pending, users, collections, simulations, openRequests] =
      await Promise.all([
        prisma.bird.count(),
        prisma.bird.count({ where: { visibility: 'PUBLIC', verificationStatus: 'VERIFIED' } }),
        prisma.bird.count({ where: { verificationStatus: 'PENDING' } }),
        prisma.user.count(),
        prisma.collection.count(),
        prisma.simulation.count(),
        prisma.birdRequest.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
      ]);
    res.json({ birds, publicBirds, pending, users, collections, simulations, openRequests });
  }),
);
router.get(
  '/birds',
  route(async (req, res) => {
    const page = numberParam(req.query.page, 1, 1, 100000),
      pageSize = 20,
      q = String(req.query.q ?? '').slice(0, 100),
      status = String(req.query.status ?? '');
    const where = {
      ...(status && ['DRAFT', 'PENDING', 'VERIFIED', 'REJECTED'].includes(status)
        ? { verificationStatus: status as 'DRAFT' | 'PENDING' | 'VERIFIED' | 'REJECTED' }
        : {}),
      ...(q
        ? {
            OR: [
              // SQLite LIKE is already case-insensitive for ASCII; `mode` is unsupported.
              { name: { contains: q, mode: 'insensitive' as const } },
              { ringNumber: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const [total, items] = await prisma.$transaction([
      prisma.bird.count({ where }),
      prisma.bird.findMany({
        where,
        include: {
          owner: { select: { name: true, email: true } },
          species: true,
          images: { select: { id: true } },
        },
        take: pageSize,
        skip: (page - 1) * pageSize,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    res.json({ items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) });
  }),
);
router.post(
  '/birds/:id/review',
  route(async (req, res) => {
    const { decision, note } = z
      .object({ decision: z.enum(['APPROVE', 'REJECT']), note: z.string().max(1000).optional() })
      .parse(req.body);
    const bird = await prisma.bird.findUnique({ where: { id: req.params.id } });
    if (!bird) throw new HttpError(404, 'Bird not found.');
    if (bird.verificationStatus !== 'PENDING')
      throw new HttpError(400, 'Only pending submissions can be reviewed.');
    const updated = await prisma.$transaction(async (tx) => {
      const updated = await tx.bird.update({
        where: { id: bird.id },
        data: {
          verificationStatus: decision === 'APPROVE' ? 'VERIFIED' : 'REJECTED',
          visibility: decision === 'APPROVE' ? 'PUBLIC' : 'PRIVATE',
          reviewNote: note ?? null,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: decision === 'APPROVE' ? 'BIRD_APPROVED' : 'BIRD_REJECTED',
          entityType: 'Bird',
          entityId: bird.id,
          details: { note: note ?? '' },
        },
      });
      return updated;
    });
    res.json(updated);
  }),
);
router.post(
  '/birds/:id/archive',
  route(async (req, res) => {
    const bird = await prisma.bird.findUnique({ where: { id: req.params.id } });
    if (!bird) throw new HttpError(404, 'Bird not found.');
    await prisma.$transaction([
      prisma.bird.update({
        where: { id: bird.id },
        data: { visibility: 'PRIVATE', verificationStatus: 'DRAFT' },
      }),
      prisma.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: 'BIRD_ARCHIVED',
          entityType: 'Bird',
          entityId: bird.id,
        },
      }),
    ]);
    res.json({ ok: true });
  }),
);
router.get(
  '/users',
  route(async (req, res) => {
    const q = String(req.query.q ?? '').slice(0, 100);
    const items = await prisma.user.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { email: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {},
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        avatarFile: true,
        loftName: true,
        _count: { select: { birds: true, collections: true } },
      },
      take: 100,
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      items: items.map(({ avatarFile, updatedAt, ...u }) => ({
        ...u,
        avatarUrl: avatarUrl({ id: u.id, avatarFile, updatedAt }),
      })),
    });
  }),
);
router.patch(
  '/users/:id/role',
  route(async (req, res) => {
    const { role } = z.object({ role: z.enum(['USER', 'ADMIN']) }).parse(req.body);
    if (req.params.id === req.authUser!.id)
      throw new HttpError(400, 'You cannot change your own administrator role.');
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) throw new HttpError(404, 'User not found.');
    const updated = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id: user.id }, data: { role } });
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: 'USER_ROLE_CHANGED',
          entityType: 'User',
          entityId: user.id,
          details: { from: user.role, to: role },
        },
      });
      return updated;
    });
    res.json({
      user: { id: updated.id, name: updated.name, email: updated.email, role: updated.role },
    });
  }),
);

router.post(
  '/birds/:id/race-results',
  route(async (req, res) => {
    const bird = await prisma.bird.findUnique({ where: { id: req.params.id } });
    if (!bird) throw new HttpError(404, 'Bird not found.');
    const data = z
      .object({
        eventName: z.string().trim().min(2).max(180),
        distanceKm: z.number().nonnegative().nullish(),
        position: z.number().int().positive().nullish(),
        totalEntrants: z.number().int().positive().nullish(),
        notes: z.string().max(1000).optional(),
      })
      .parse(req.body);
    if (data.position && data.totalEntrants && data.position > data.totalEntrants)
      throw new HttpError(400, 'Position cannot exceed total entrants.');
    const race = await prisma.$transaction(async (tx) => {
      const race = await tx.raceResult.create({ data: { birdId: bird.id, ...data } });
      await tx.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: 'RACE_RESULT_ADDED',
          entityType: 'Bird',
          entityId: bird.id,
          details: { raceId: race.id, eventName: data.eventName },
        },
      });
      return race;
    });
    res.status(201).json(race);
  }),
);
router.delete(
  '/race-results/:id',
  route(async (req, res) => {
    const result = await prisma.raceResult.findUnique({ where: { id: req.params.id } });
    if (!result) throw new HttpError(404, 'Race result not found.');
    await prisma.$transaction([
      prisma.raceResult.delete({ where: { id: result.id } }),
      prisma.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: 'RACE_RESULT_DELETED',
          entityType: 'Bird',
          entityId: result.birdId,
          details: { resultId: result.id },
        },
      }),
    ]);
    res.json({ ok: true });
  }),
);
router.post(
  '/birds/:id/sources',
  route(async (req, res) => {
    const bird = await prisma.bird.findUnique({ where: { id: req.params.id } });
    if (!bird) throw new HttpError(404, 'Bird not found.');
    const data = z
      .object({
        fileName: z.string().trim().min(3).max(200),
        page: z.number().int().positive(),
        sourceNote: z.string().max(2000).optional(),
        verified: z.boolean().default(false),
      })
      .parse(req.body);
    const source = await prisma.$transaction(async (tx) => {
      const source = await tx.pedigreeSource.upsert({
        where: {
          birdId_fileName_page: { birdId: bird.id, fileName: data.fileName, page: data.page },
        },
        create: { ...data, birdId: bird.id },
        update: { sourceNote: data.sourceNote, verified: data.verified },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: 'SOURCE_LINKED',
          entityType: 'Bird',
          entityId: bird.id,
          details: { sourceId: source.id, document: data.fileName, page: data.page },
        },
      });
      return source;
    });
    res.status(201).json(source);
  }),
);
router.get(
  '/genetics/rules',
  route(async (_req, res) => {
    const items = await prisma.geneticRule.findMany({
      include: { species: true },
      orderBy: { title: 'asc' },
    });
    res.json({ items });
  }),
);
router.patch(
  '/genetics/rules/:id',
  route(async (req, res) => {
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    const rule = await prisma.geneticRule.findUnique({ where: { id: req.params.id } });
    if (!rule) throw new HttpError(404, 'Rule not found.');
    const updated = await prisma.$transaction(async (tx) => {
      const updated = await tx.geneticRule.update({ where: { id: rule.id }, data: { enabled } });
      await tx.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: 'GENETIC_RULE_TOGGLED',
          entityType: 'GeneticRule',
          entityId: rule.id,
          details: { enabled },
        },
      });
      return updated;
    });
    res.json(updated);
  }),
);
router.get(
  '/audit',
  route(async (_req, res) => {
    const items = await prisma.auditLog.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { name: true, email: true } } },
    });
    res.json({ items });
  }),
);
const requestStatuses = ['OPEN', 'IN_REVIEW', 'ADDED', 'DECLINED'] as const;
router.get(
  '/requests',
  route(async (req, res) => {
    const page = numberParam(req.query.page, 1, 1, 100000),
      pageSize = 20,
      status = String(req.query.status ?? '');
    const where = (requestStatuses as readonly string[]).includes(status)
      ? { status: status as (typeof requestStatuses)[number] }
      : {};
    const [total, items] = await prisma.$transaction([
      prisma.birdRequest.count({ where }),
      prisma.birdRequest.findMany({
        where,
        include: { user: { select: { name: true, email: true } } },
        take: pageSize,
        skip: (page - 1) * pageSize,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    res.json({ items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) });
  }),
);
router.patch(
  '/requests/:id',
  route(async (req, res) => {
    const data = z
      .object({
        status: z.enum(requestStatuses).optional(),
        adminNote: z.string().trim().max(2000).nullish(),
      })
      .parse(req.body);
    const existing = await prisma.birdRequest.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Request not found.');
    const updated = await prisma.$transaction(async (tx) => {
      const updated = await tx.birdRequest.update({
        where: { id: existing.id },
        data: {
          ...(data.status ? { status: data.status } : {}),
          ...(data.adminNote !== undefined ? { adminNote: data.adminNote || null } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: 'BIRD_REQUEST_UPDATED',
          entityType: 'BirdRequest',
          entityId: existing.id,
          details: { from: existing.status, to: updated.status },
        },
      });
      return updated;
    });
    res.json(updated);
  }),
);
export default router;

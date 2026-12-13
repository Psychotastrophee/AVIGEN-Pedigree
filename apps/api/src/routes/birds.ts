import { Router } from 'express';
import { z } from 'zod';
import { Sex, type Prisma } from '@prisma/client';
import { prisma } from '../lib/db.js';
import { route, HttpError, numberParam } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { deleteFiles } from '../lib/storage.js';
import { assertBelow, RECORD_LIMITS } from '../lib/quotas.js';
const router = Router();
export const publicWhere = {
  visibility: 'PUBLIC' as const,
  verificationStatus: 'VERIFIED' as const,
};
const birdInclude = {
  species: true,
  images: { select: { id: true, alt: true, isPrimary: true } },
  aliases: true,
} as const;
const detailInclude = {
  ...birdInclude,
  father: { include: { species: true, images: { select: { id: true, alt: true } } } },
  mother: { include: { species: true, images: { select: { id: true, alt: true } } } },
  raceResults: true,
  genotypes: true,
  sources: true,
  owner: { select: { id: true, name: true } },
} as const;
/** A bird's editable fields, without defaults (so a partial edit never resets anything). */
const birdFields = z.object({
  name: z.string().trim().min(2).max(120),
  ringNumber: z.string().trim().min(1).max(100),
  ringAuthority: z.string().max(80).nullish(),
  sex: z.nativeEnum(Sex),
  color: z.string().max(100).nullish(),
  pattern: z.string().max(100).nullish(),
  breed: z.string().max(100).nullish(),
  bloodline: z.string().max(120).nullish(),
  country: z.string().max(100).nullish(),
  region: z.string().max(100).nullish(),
  loft: z.string().max(120).nullish(),
  birthYear: z.number().int().min(1800).max(2200).nullish(),
  hatchDate: z.string().datetime().nullish(),
  notes: z.string().max(10000).nullish(),
  fatherId: z.string().nullish(),
  motherId: z.string().nullish(),
  speciesId: z.string().min(1),
  aliases: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
});
/** A new bird: sex may be left out and is then recorded as unknown. */
export const editableBird = birdFields.extend({ sex: z.nativeEnum(Sex).default('UNKNOWN') });
/**
 * An edit: only the fields sent change. Built from the fields without defaults,
 * because Zod applies a default even inside .partial(), which would reset them.
 */
export const birdEdit = birdFields.partial();
export function safeBird(
  reqUser: Express.Request['authUser'],
  bird: { visibility: string; verificationStatus: string; ownerId: string | null },
) {
  return (
    (bird.visibility === 'PUBLIC' && bird.verificationStatus === 'VERIFIED') ||
    (!!reqUser && (reqUser.role === 'ADMIN' || bird.ownerId === reqUser.id))
  );
}
/**
 * Removes what only the owner and administrators should see (who owns the
 * record and the reviewer's internal note) before a bird is sent to anyone else.
 */
export function redactBird<
  T extends { ownerId?: string | null; reviewNote?: string | null; owner?: unknown },
>(viewer: Express.Request['authUser'], bird: T): T {
  if (viewer && (viewer.role === 'ADMIN' || viewer.id === bird.ownerId)) return bird;
  const { ownerId: _ownerId, reviewNote: _reviewNote, owner: _owner, ...rest } = bird;
  return rest as T;
}
export async function validateParentLinks(
  data: { fatherId?: string | null; motherId?: string | null },
  selfId?: string,
  user?: Express.Request['authUser'],
) {
  if (data.fatherId && data.motherId && data.fatherId === data.motherId)
    throw new HttpError(400, 'Father and mother cannot be the same bird.');
  for (const [field, id, sex] of [
    ['fatherId', data.fatherId, 'MALE'],
    ['motherId', data.motherId, 'FEMALE'],
  ] as const) {
    if (!id) continue;
    if (id === selfId) throw new HttpError(400, 'A bird cannot be its own parent.');
    const parent = await prisma.bird.findUnique({
      where: { id },
      select: {
        id: true,
        sex: true,
        fatherId: true,
        motherId: true,
        ownerId: true,
        visibility: true,
        verificationStatus: true,
      },
    });
    if (!parent) throw new HttpError(400, `Selected ${field} does not exist.`);
    if (parent.sex !== sex) throw new HttpError(400, `Selected ${field} must have sex ${sex}.`);
    if (user && !safeBird(user, parent))
      throw new HttpError(403, 'Selected parent is private to another breeder.');
    if (selfId) {
      const seen = new Set<string>();
      const frontier = [id];
      while (frontier.length) {
        const n = frontier.splice(0, 80);
        if (n.includes(selfId))
          throw new HttpError(400, 'The proposed parent would create a cycle in the pedigree.');
        const fresh = n.filter((x) => !seen.has(x));
        fresh.forEach((x) => seen.add(x));
        const records = await prisma.bird.findMany({
          where: { id: { in: fresh } },
          select: { fatherId: true, motherId: true },
        });
        for (const r of records) {
          if (r.fatherId && !seen.has(r.fatherId)) frontier.push(r.fatherId);
          if (r.motherId && !seen.has(r.motherId)) frontier.push(r.motherId);
        }
        if (seen.size > 5000) throw new HttpError(400, 'Ancestry exceeds validation safety limit.');
      }
    }
  }
}
router.get(
  '/',
  route(async (req, res) => {
    const page = numberParam(req.query.page, 1, 1, 100000),
      pageSize = numberParam(req.query.pageSize, 12, 1, 48);
    const q = String(req.query.q ?? '')
        .trim()
        .slice(0, 100),
      sex = String(req.query.sex ?? ''),
      country = String(req.query.country ?? ''),
      color = String(req.query.color ?? ''),
      region = String(req.query.region ?? ''),
      breed = String(req.query.breed ?? '');
    const where: Prisma.BirdWhereInput = { ...publicWhere };
    // Postgres matches case by default; searches here should not.
    if (q)
      where.OR = [
        { name: { contains: q, mode: 'insensitive' as const } },
        { ringNumber: { contains: q, mode: 'insensitive' as const } },
        { aliases: { some: { name: { contains: q, mode: 'insensitive' as const } } } },
      ];
    if (sex && ['MALE', 'FEMALE', 'UNKNOWN'].includes(sex)) where.sex = sex as Sex;
    for (const [field, value] of [
      ['country', country],
      ['color', color],
      ['region', region],
      ['breed', breed],
    ] as const)
      if (value)
        Object.assign(where, {
          [field]: { contains: value.slice(0, 70), mode: 'insensitive' as const },
        });
    if (req.query.hasPedigree === 'true') {
      const pedigreeCondition: Prisma.BirdWhereInput = {
        OR: [{ fatherId: { not: null } }, { motherId: { not: null } }],
      };
      if (q) {
        const searchOr = where.OR;
        delete where.OR;
        where.AND = [{ OR: searchOr }, pedigreeCondition];
      } else {
        delete where.OR;
        where.AND = [pedigreeCondition];
      }
    }
    const [total, items] = await prisma.$transaction([
      prisma.bird.count({ where }),
      prisma.bird.findMany({
        where,
        include: birdInclude,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
      }),
    ]);
    res.json({
      items: items.map((b) => redactBird(req.authUser, b)),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    });
  }),
);
/** Countries and colours recorded on public birds, for the directory's filter menus. */
router.get(
  '/filters',
  route(async (_req, res) => {
    const distinctValues = async (field: 'country' | 'color') => {
      const rows = await prisma.bird.findMany({
        where: { ...publicWhere, [field]: { not: null } },
        distinct: [field],
        select: { [field]: true },
      });
      // Same value written with different case or spacing is listed once.
      const seen = new Map<string, string>();
      for (const row of rows) {
        const value = String((row as Record<string, unknown>)[field] ?? '').trim();
        if (value && !seen.has(value.toLowerCase())) seen.set(value.toLowerCase(), value);
      }
      return [...seen.values()].sort((a, b) => a.localeCompare(b));
    };
    const [countries, colors] = await Promise.all([
      distinctValues('country'),
      distinctValues('color'),
    ]);
    res.json({ countries, colors });
  }),
);
router.get(
  '/mine',
  requireUser,
  route(async (req, res) => {
    const items = await prisma.bird.findMany({
      where: { ownerId: req.authUser!.id },
      include: birdInclude,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items });
  }),
);
router.get(
  '/:id/pedigree',
  route(async (req, res) => {
    const depth = numberParam(req.query.depth, 5, 1, 9),
      root = await prisma.bird.findUnique({ where: { id: req.params.id }, include: birdInclude });
    if (!root || !safeBird(req.authUser, root)) throw new HttpError(404, 'Bird not found.');
    const nodes: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    const repeatedIds = new Set<string>();
    let frontier = [{ bird: root, generation: 0 }];
    while (frontier.length) {
      const expand: NonNullable<typeof root>[] = [];
      for (const { bird, generation } of frontier) {
        if (seen.has(bird.id)) {
          repeatedIds.add(bird.id);
          continue;
        }
        seen.add(bird.id);
        nodes.push({
          ...redactBird(req.authUser, bird),
          generation,
          hasHiddenAncestors: generation >= depth - 1 && !!(bird.fatherId || bird.motherId),
        });
        if (generation < depth - 1) expand.push(bird);
      }
      // One query per generation instead of one per ancestor.
      const parentIds = [
        ...new Set(
          expand.flatMap((b) => [b.fatherId, b.motherId]).filter((id): id is string => !!id),
        ),
      ];
      const parents = parentIds.length
        ? await prisma.bird.findMany({ where: { id: { in: parentIds } }, include: birdInclude })
        : [];
      const byId = new Map(parents.map((p) => [p.id, p]));
      const generation = frontier[0].generation + 1;
      const next: typeof frontier = [];
      // Keep sire-then-dam order per child so repeated ancestors are detected as before.
      for (const bird of expand)
        for (const id of [bird.fatherId, bird.motherId]) {
          const parent = id ? byId.get(id) : undefined;
          if (parent && safeBird(req.authUser, parent)) next.push({ bird: parent, generation });
        }
      frontier = next;
    }
    res.json({ rootId: root.id, depth, nodes, repeatedIds: [...repeatedIds] });
  }),
);
router.get(
  '/:id',
  route(async (req, res) => {
    const bird = await prisma.bird.findUnique({
      where: { id: req.params.id },
      include: detailInclude,
    });
    if (!bird || !safeBird(req.authUser, bird)) throw new HttpError(404, 'Bird not found.');
    // Do not disclose another user's private parent record through a public child's nested object.
    const { father, mother, ...rest } = bird;
    res.json({
      ...redactBird(req.authUser, rest),
      father: father && safeBird(req.authUser, father) ? redactBird(req.authUser, father) : null,
      mother: mother && safeBird(req.authUser, mother) ? redactBird(req.authUser, mother) : null,
    });
  }),
);
router.post(
  '/',
  requireUser,
  route(async (req, res) => {
    const data = editableBird.parse(req.body);
    await validateParentLinks(data, undefined, req.authUser);
    const { aliases, ...birdData } = data;
    const isAdmin = req.authUser!.role === 'ADMIN';
    if (!isAdmin)
      assertBelow(
        await prisma.bird.count({ where: { ownerId: req.authUser!.id } }),
        RECORD_LIMITS.birds,
        'birds',
      );
    const created = await prisma.bird.create({
      data: {
        ...birdData,
        hatchDate: birdData.hatchDate ? new Date(birdData.hatchDate) : null,
        ownerId: isAdmin ? null : req.authUser!.id,
        visibility: isAdmin ? 'PUBLIC' : 'PRIVATE',
        verificationStatus: isAdmin ? 'VERIFIED' : 'DRAFT',
        aliases: aliases?.length ? { create: aliases.map((name) => ({ name })) } : undefined,
      },
    });
    res.status(201).json(created);
  }),
);
router.patch(
  '/:id',
  requireUser,
  route(async (req, res) => {
    const current = await prisma.bird.findUnique({ where: { id: req.params.id } });
    if (!current) throw new HttpError(404, 'Bird not found.');
    const isAdmin = req.authUser!.role === 'ADMIN';
    if (
      !isAdmin &&
      (current.ownerId !== req.authUser!.id || current.verificationStatus === 'VERIFIED')
    )
      throw new HttpError(403, 'Published records can only be edited by administrators.');
    const data = birdEdit.parse(req.body);
    await validateParentLinks(
      { fatherId: data.fatherId ?? current.fatherId, motherId: data.motherId ?? current.motherId },
      current.id,
      req.authUser,
    );
    const { aliases, ...fields } = data;
    const updated = await prisma.bird.update({
      where: { id: current.id },
      data: {
        ...fields,
        hatchDate: fields.hatchDate
          ? new Date(fields.hatchDate)
          : fields.hatchDate === null
            ? null
            : undefined,
        ...(!isAdmin ? { verificationStatus: 'DRAFT', visibility: 'PRIVATE' } : {}),
        ...(aliases
          ? { aliases: { deleteMany: {}, create: aliases.map((name) => ({ name })) } }
          : {}),
      },
    });
    if (isAdmin)
      await prisma.auditLog.create({
        data: {
          actorId: req.authUser!.id,
          action: 'BIRD_EDITED',
          entityType: 'Bird',
          entityId: current.id,
          details: { fields: Object.keys(fields) },
        },
      });
    res.json(updated);
  }),
);

router.post(
  '/:id/genotypes',
  requireUser,
  route(async (req, res) => {
    const bird = await prisma.bird.findUnique({ where: { id: req.params.id } });
    if (!bird) throw new HttpError(404, 'Bird not found.');
    const admin = req.authUser!.role === 'ADMIN';
    if (!admin && (bird.ownerId !== req.authUser!.id || bird.verificationStatus === 'VERIFIED'))
      throw new HttpError(403, 'Only administrators can change published bird genotypes.');
    const data = z
      .object({
        ruleKey: z.enum(['recessive-red', 'dilute']),
        genotype: z.string().max(20),
        evidence: z.string().trim().min(6).max(1200),
      })
      .parse(req.body);
    const rule = await prisma.geneticRule.findUnique({ where: { ruleKey: data.ruleKey } });
    if (!rule || rule.speciesId !== bird.speciesId)
      throw new HttpError(400, 'This genetic rule does not apply to the bird species.');
    const accepted =
      data.ruleKey === 'recessive-red'
        ? ['E/E', 'E/e', 'e/e']
        : bird.sex === 'MALE'
          ? ['D/D', 'D/d', 'd/d']
          : bird.sex === 'FEMALE'
            ? ['D/W', 'd/W']
            : [];
    if (!accepted.includes(data.genotype))
      throw new HttpError(400, 'Genotype is not valid for this pigeon sex and rule.');
    const genotype = await prisma.$transaction(async (tx) => {
      const genotype = await tx.birdGenotype.upsert({
        where: { birdId_ruleKey: { birdId: bird.id, ruleKey: data.ruleKey } },
        create: { ...data, birdId: bird.id, verified: admin },
        update: { genotype: data.genotype, evidence: data.evidence, verified: admin },
      });
      if (admin)
        await tx.auditLog.create({
          data: {
            actorId: req.authUser!.id,
            action: 'GENOTYPE_RECORDED',
            entityType: 'Bird',
            entityId: bird.id,
            details: { ruleKey: data.ruleKey, genotype: data.genotype, verified: true },
          },
        });
      return genotype;
    });
    res.json(genotype);
  }),
);
router.delete(
  '/:id',
  requireUser,
  route(async (req, res) => {
    const bird = await prisma.bird.findUnique({
      where: { id: req.params.id },
      include: { images: true },
    });
    if (!bird || bird.ownerId !== req.authUser!.id || bird.verificationStatus === 'VERIFIED')
      throw new HttpError(403, 'Only your unpublished bird records may be removed.');
    const [descendants, pairs, offspring] = await Promise.all([
      prisma.bird.count({ where: { OR: [{ fatherId: bird.id }, { motherId: bird.id }] } }),
      prisma.breedingPair.count({ where: { OR: [{ sireId: bird.id }, { damId: bird.id }] } }),
      prisma.offspring.count({ where: { birdId: bird.id } }),
    ]);
    if (descendants || pairs || offspring)
      throw new HttpError(
        409,
        'This bird is referenced by descendants, breeding pairs or clutch records. Remove those relationships first to preserve genealogy.',
      );
    await prisma.bird.delete({ where: { id: bird.id } });
    // Delete uploaded bytes after database records are removed; missing files are harmless.
    await deleteFiles(bird.images.map((i) => i.fileName));
    res.json({ ok: true });
  }),
);
router.post(
  '/:id/submit',
  requireUser,
  route(async (req, res) => {
    const bird = await prisma.bird.findUnique({ where: { id: req.params.id } });
    if (!bird || bird.ownerId !== req.authUser!.id)
      throw new HttpError(404, 'Your bird was not found.');
    if (bird.verificationStatus === 'VERIFIED') throw new HttpError(400, 'Already published.');
    await prisma.bird.update({
      where: { id: bird.id },
      data: { verificationStatus: 'PENDING', visibility: 'PRIVATE', reviewNote: null },
    });
    res.json({ ok: true, status: 'PENDING' });
  }),
);
export default router;

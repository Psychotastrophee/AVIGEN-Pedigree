import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { route, HttpError } from '../lib/http.js';
import { simulate } from '../genetics/engine.js';
import { requireUser } from '../lib/auth.js';
import { assertBelow, RECORD_LIMITS } from '../lib/quotas.js';
const router = Router();
router.get(
  '/rules',
  route(async (_req, res) => {
    const items = await prisma.geneticRule.findMany({
      where: { enabled: true },
      include: { species: true },
      orderBy: { title: 'asc' },
    });
    res.json({ items });
  }),
);
router.post(
  '/simulate',
  route(async (req, res) => {
    const data = z
      .object({
        ruleKey: z.string().min(1).max(100),
        sireGenotype: z.string().max(50),
        damGenotype: z.string().max(50),
        save: z.boolean().optional(),
      })
      .parse(req.body);
    const rule = await prisma.geneticRule.findUnique({ where: { ruleKey: data.ruleKey } });
    if (!rule || !rule.enabled) throw new HttpError(404, 'Inheritance rule not available.');
    const result = simulate(data.ruleKey, data.sireGenotype, data.damGenotype);
    if (data.save && req.authUser) {
      assertBelow(
        await prisma.simulation.count({ where: { ownerId: req.authUser.id } }),
        RECORD_LIMITS.simulations,
        'saved predictions',
      );
      await prisma.simulation.create({
        data: {
          ownerId: req.authUser.id,
          ruleKey: data.ruleKey,
          sireGenotype: data.sireGenotype,
          damGenotype: data.damGenotype,
          resultJson: JSON.parse(JSON.stringify(result)),
        },
      });
    }
    res.json(result);
  }),
);
router.get(
  '/mine',
  requireUser,
  route(async (req, res) => {
    const items = await prisma.simulation.findMany({
      where: { ownerId: req.authUser!.id },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    res.json({ items });
  }),
);
export default router;

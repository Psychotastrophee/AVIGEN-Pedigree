import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/db.js';
import { route, HttpError } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';

const router = Router();
const MAX_REQUESTS_PER_DAY = 10;

/** Treats blank strings as "not provided" so optional form fields can be left empty. */
const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().max(max).optional(),
  );

export const birdRequestInput = z.object({
  birdName: z.string().trim().min(2, 'Enter the bird’s name.').max(120),
  ringNumber: optionalText(100),
  details: optionalText(2000),
  contactName: optionalText(120),
  contactEmail: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().toLowerCase().email('Enter a valid email address.').max(180).optional(),
  ),
});
export type BirdRequestInput = z.infer<typeof birdRequestInput>;

const publicRequest = {
  id: true,
  birdName: true,
  ringNumber: true,
  details: true,
  status: true,
  adminNote: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Records a request for a bird that is not in the directory yet.
 * Shared by the request form and the assistant so both follow the same rules.
 */
export async function createBirdRequest(
  input: BirdRequestInput,
  user: Express.Request['authUser'],
  source: 'FORM' | 'ASSISTANT',
) {
  if (!user && !input.contactEmail)
    throw new HttpError(
      400,
      'Add an email address so the team can tell you when the bird is added, or sign in first.',
    );
  // A repeated submission within a day returns the open request instead of creating a duplicate.
  const since = new Date(Date.now() - 864e5);
  const existing = await prisma.birdRequest.findFirst({
    where: {
      status: 'OPEN',
      birdName: input.birdName,
      createdAt: { gte: since },
      ...(user ? { userId: user.id } : { contactEmail: input.contactEmail }),
    },
    select: publicRequest,
  });
  if (existing) return { request: existing, duplicate: true };
  // A hard daily cap per person, whatever the route (form or assistant). It
  // stops a script, or an assistant manipulated by text it read, from flooding
  // the team's inbox.
  const recent = await prisma.birdRequest.count({
    where: {
      createdAt: { gte: since },
      ...(user ? { userId: user.id } : { contactEmail: input.contactEmail }),
    },
  });
  if (recent >= MAX_REQUESTS_PER_DAY)
    throw new HttpError(
      429,
      `You can send up to ${MAX_REQUESTS_PER_DAY} bird requests a day. Please try again tomorrow.`,
    );
  const request = await prisma.birdRequest.create({
    data: {
      birdName: input.birdName,
      ringNumber: input.ringNumber ?? null,
      details: input.details ?? null,
      contactName: input.contactName ?? user?.name ?? null,
      contactEmail: input.contactEmail ?? user?.email ?? null,
      source,
      userId: user?.id ?? null,
    },
    select: publicRequest,
  });
  return { request, duplicate: false };
}

const submitLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests from this connection. Please try again later.' },
});

router.post(
  '/',
  submitLimit,
  route(async (req, res) => {
    const input = birdRequestInput.parse(req.body);
    const { request, duplicate } = await createBirdRequest(input, req.authUser, 'FORM');
    res.status(duplicate ? 200 : 201).json({ ...request, duplicate });
  }),
);

router.get(
  '/mine',
  requireUser,
  route(async (req, res) => {
    const items = await prisma.birdRequest.findMany({
      where: { userId: req.authUser!.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: publicRequest,
    });
    res.json({ items });
  }),
);

export default router;

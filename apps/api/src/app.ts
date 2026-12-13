import './lib/env.js';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { createHash, timingSafeEqual } from 'node:crypto';
import { attachUser } from './lib/auth.js';
import { apiLimit, configureProxy, noStore, sameOriginWrites, writeLimit } from './lib/security.js';
import { errorHandler, HttpError } from './lib/http.js';
import { prisma } from './lib/db.js';
import { removeExpiredCounters } from './lib/counters.js';
import auth from './routes/auth.js';
import birds from './routes/birds.js';
import collections from './routes/collections.js';
import breeding from './routes/breeding.js';
import genetics from './routes/genetics.js';
import admin from './routes/admin.js';
import media from './routes/media.js';
import requests from './routes/requests.js';
import assistant from './routes/assistant.js';
import account from './routes/account.js';
const app = express();
app.disable('x-powered-by');
configureProxy(app);
/**
 * The API only returns JSON and images, never pages, so its responses get the
 * strictest policy: nothing may load from them and nothing may frame them.
 */
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true, preload: true },
  }),
);
/**
 * The website's address when it is served from somewhere other than the API
 * (local development: Vite on :5173). In production the site and the API share
 * one address, so no cross-origin access is granted unless WEB_ORIGIN says so:
 * a missing setting fails closed instead of trusting a development address.
 */
const origin =
  process.env.WEB_ORIGIN?.trim() ||
  (process.env.NODE_ENV === 'production' ? undefined : 'http://localhost:5173');
if (origin) app.use(cors({ origin, credentials: true }));
// Every write must come from the site itself (cross-site request forgery guard).
app.use(sameOriginWrites(origin));
app.use('/api', apiLimit, writeLimit, noStore);
app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());
app.use('/api', attachUser);
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'avigen-api' }));
// Daily housekeeping, called by Vercel Cron (see vercel.json) with CRON_SECRET.
app.get('/api/cron/sessions', async (req, res, next) => {
  try {
    const secret = process.env.CRON_SECRET;
    // Compare digests in constant time, so response timing reveals nothing about the secret.
    const digest = (s: string) => createHash('sha256').update(s).digest();
    if (
      !secret ||
      !timingSafeEqual(digest(req.get('authorization') ?? ''), digest(`Bearer ${secret}`))
    )
      throw new HttpError(401, 'Not allowed.');
    const { count } = await prisma.session.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
    const counters = await removeExpiredCounters();
    res.json({ ok: true, removed: count, counters });
  } catch (e) {
    next(e);
  }
});
/**
 * Where privacy requests go, shown on the privacy notice. Kept in an environment
 * variable (PRIVACY_CONTACT_EMAIL) rather than in the code, so the address is not
 * committed to the public repository and can change without a code change.
 */
app.get('/api/privacy', (_req, res) => {
  const contact = process.env.PRIVACY_CONTACT_EMAIL?.trim() ?? '';
  res.json({ contact: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? contact : null });
});
app.get('/api/meta', async (_req, res, next) => {
  try {
    res.json({ species: await prisma.species.findMany({ include: { breeds: true } }) });
  } catch (e) {
    next(e);
  }
});
app.use('/api/auth', auth);
app.use('/api/birds', birds);
app.use('/api/collections', collections);
app.use('/api/breeding', breeding);
app.use('/api/genetics', genetics);
app.use('/api/admin', admin);
app.use('/api/media', media);
app.use('/api/requests', requests);
app.use('/api/assistant', assistant);
app.use('/api/account', account);
app.use((_req, _res, next) => next(new HttpError(404, 'Endpoint not found.')));
app.use(errorHandler);
export default app;

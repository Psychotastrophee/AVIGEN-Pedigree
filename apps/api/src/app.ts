import './lib/env.js';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { attachUser } from './lib/auth.js';
import { apiLimit, configureProxy, noStore, sameOriginWrites, writeLimit } from './lib/security.js';
import { errorHandler, HttpError } from './lib/http.js';
import { prisma } from './lib/db.js';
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
app.use(helmet());
const origin = process.env.WEB_ORIGIN || 'http://localhost:5173';
app.use(cors({ origin, credentials: true }));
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
    if (!secret || req.get('authorization') !== `Bearer ${secret}`)
      throw new HttpError(401, 'Not allowed.');
    const { count } = await prisma.session.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
    res.json({ ok: true, removed: count });
  } catch (e) {
    next(e);
  }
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

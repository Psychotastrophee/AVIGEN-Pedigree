import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { attachUser } from './lib/auth.js';
import { errorHandler, HttpError } from './lib/http.js';
import { prisma } from './lib/db.js';
import auth from './routes/auth.js';
import birds from './routes/birds.js';
import collections from './routes/collections.js';
import breeding from './routes/breeding.js';
import genetics from './routes/genetics.js';
import admin from './routes/admin.js';
import media from './routes/media.js';
const app = express();
app.disable('x-powered-by');
app.use(helmet());
const origin = process.env.WEB_ORIGIN || 'http://localhost:5173';
app.use(cors({ origin, credentials: true }));
// Cross-origin requests may read public data, but all state-changing browser requests must be from the configured web origin.
app.use((req, res, next) => {
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    const sentOrigin = req.get('Origin');
    if (sentOrigin && sentOrigin !== origin)
      return next(new HttpError(403, 'Request origin not allowed.'));
  }
  next();
});
app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());
app.use('/api', attachUser);
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'avigen-api' }));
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
app.use((_req, _res, next) => next(new HttpError(404, 'Endpoint not found.')));
app.use(errorHandler);
export default app;

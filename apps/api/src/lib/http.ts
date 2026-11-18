import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const route =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError)
    return res.status(400).json({
      error: 'Invalid input',
      issues: err.issues.map((x) => ({ path: x.path.join('.'), message: x.message })),
    });
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002')
      return res.status(409).json({ error: 'A record with these values already exists.' });
    if (err.code === 'P2003')
      return res.status(400).json({ error: 'Invalid relationship or referenced record.' });
    if (err.code === 'P2025') return res.status(404).json({ error: 'Record not found.' });
  }
  console.error('[api-error]', err);
  return res.status(500).json({ error: 'Unexpected server error.' });
}
export const numberParam = (raw: unknown, def: number, min: number, max: number) => {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : def;
};

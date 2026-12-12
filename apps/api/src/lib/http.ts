import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { MulterError } from 'multer';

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
  // Upload problems (file too large, too many files) are the client's to fix.
  if (err instanceof MulterError)
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      error:
        err.code === 'LIMIT_FILE_SIZE'
          ? 'That file is too large.'
          : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'Too many files, or a file in an unexpected field.'
            : 'The upload could not be read.',
    });
  // Body-parser errors (malformed JSON, body too large) carry a 4xx status.
  const status = (err as { status?: unknown; expose?: unknown })?.status;
  if (typeof status === 'number' && status >= 400 && status < 500)
    return res.status(status).json({
      error: status === 413 ? 'The request is too large.' : 'The request could not be read.',
    });
  // Never send internal details to the client; they go to the server log only.
  console.error('[api-error]', err);
  return res.status(500).json({ error: 'Unexpected server error.' });
}
export const numberParam = (raw: unknown, def: number, min: number, max: number) => {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : def;
};

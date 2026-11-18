import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, Response, NextFunction } from 'express';
import type { User } from '@prisma/client';
import { prisma } from './db.js';
import { HttpError } from './http.js';

const derive = promisify(scrypt);
const cookieName = 'avigen_session';
const sessionDays = 7;
export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  createdAt: u.createdAt,
});
export async function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex');
  const derived = (await derive(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${derived.toString('hex')}`;
}
export async function verifyPassword(password: string, hash: string) {
  const [algorithm, salt, hex] = hash.split(':');
  if (algorithm !== 'scrypt' || !salt || !hex || hex.length !== 128) return false;
  const guess = (await derive(password, salt, 64)) as Buffer;
  return timingSafeEqual(guess, Buffer.from(hex, 'hex'));
}
function sessionHash(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}
export async function issueSession(res: Response, userId: string) {
  const raw = randomBytes(32).toString('base64url');
  await prisma.session.create({
    data: {
      userId,
      tokenHash: sessionHash(raw),
      expiresAt: new Date(Date.now() + sessionDays * 864e5),
    },
  });
  res.cookie(cookieName, raw, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: sessionDays * 864e5,
  });
}
export async function clearSession(req: Request, res: Response) {
  const token = req.cookies?.[cookieName];
  if (typeof token === 'string')
    await prisma.session.deleteMany({ where: { tokenHash: sessionHash(token) } });
  res.clearCookie(cookieName, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}
export async function attachUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const raw = req.cookies?.[cookieName];
    if (typeof raw === 'string' && raw.length < 256) {
      const session = await prisma.session.findUnique({
        where: { tokenHash: sessionHash(raw) },
        include: { user: true },
      });
      if (session && session.expiresAt > new Date()) req.authUser = publicUser(session.user);
    }
    next();
  } catch (err) {
    next(err);
  }
}
export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.authUser) return next(new HttpError(401, 'Please sign in.'));
  next();
}
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.authUser?.role !== 'ADMIN')
    return next(new HttpError(403, 'Administrator permission required.'));
  next();
}
declare global {
  namespace Express {
    interface Request {
      authUser?: ReturnType<typeof publicUser>;
    }
  }
}

import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, Response, NextFunction } from 'express';
import type { User } from '@prisma/client';
import { prisma } from './db.js';
import { HttpError } from './http.js';

const derive = promisify(scrypt);
const cookieName = 'avigen_session';
const sessionDays = 7;
/** Address of a user's profile photo; the version changes whenever the profile is saved. */
export const avatarUrl = (u: Pick<User, 'id' | 'avatarFile' | 'updatedAt'>) =>
  u.avatarFile ? `/api/account/avatar/${u.id}?v=${u.updatedAt.getTime()}` : null;
export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  createdAt: u.createdAt,
  avatarUrl: avatarUrl(u),
  loftName: u.loftName,
  location: u.location,
  bio: u.bio,
  website: u.website,
});
/**
 * Passwords are Unicode-normalised (NFKC) before hashing, so the same password typed
 * on different keyboards or devices matches (NIST SP 800-63B).
 */
const normalise = (password: string) => password.normalize('NFKC');
export async function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex');
  const derived = (await derive(normalise(password), salt, 64)) as Buffer;
  return `scrypt:${salt}:${derived.toString('hex')}`;
}
/**
 * A well-formed hash of a random password, checked when an email has no
 * account so a failed sign-in takes the same time either way.
 */
export const DUMMY_HASH = `scrypt:${'0'.repeat(32)}:${'0'.repeat(128)}`;
export async function verifyPassword(password: string, hash: string) {
  const [algorithm, salt, hex] = hash.split(':');
  if (algorithm !== 'scrypt' || !salt || !hex || hex.length !== 128) return false;
  const stored = Buffer.from(hex, 'hex');
  const guess = (await derive(normalise(password), salt, 64)) as Buffer;
  if (timingSafeEqual(guess, stored)) return true;
  // Passwords set before normalisation was added were hashed as typed.
  if (normalise(password) === password) return false;
  return timingSafeEqual((await derive(password, salt, 64)) as Buffer, stored);
}
function sessionHash(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}
export async function issueSession(req: Request, res: Response, userId: string) {
  const raw = randomBytes(32).toString('base64url');
  // Tidy this person's expired sessions while we're here.
  await prisma.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } });
  await prisma.session.create({
    data: {
      userId,
      tokenHash: sessionHash(raw),
      expiresAt: new Date(Date.now() + sessionDays * 864e5),
      userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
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
      if (session && session.expiresAt > new Date()) {
        req.authUser = publicUser(session.user);
        req.sessionId = session.id;
        // Keep "last active" on the devices list roughly current without a write per request.
        if (Date.now() - session.lastSeenAt.getTime() > 5 * 60 * 1000)
          void prisma.session
            .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
            .catch(() => undefined);
      }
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
      /** The signed-in session behind this request, if any. */
      sessionId?: string;
    }
  }
}

import type { Express, NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { HttpError } from './http.js';

/**
 * Cross-cutting protections. Each one is small; together they cover request
 * flooding, cross-site requests, caching of private data, password guessing
 * and weak passwords.
 */

/**
 * Behind a reverse proxy (Nginx, a PaaS load balancer, Cloudflare) the visitor's
 * address arrives in X-Forwarded-For. Rate limits must use it, but only when a
 * trusted proxy set it; otherwise anyone could fake their address. Set
 * TRUST_PROXY to the number of proxies in front of the API (usually 1).
 */
export function configureProxy(app: Express) {
  const hops = Number(process.env.TRUST_PROXY ?? 0);
  if (Number.isInteger(hops) && hops > 0) app.set('trust proxy', hops);
}

const limitMessage = (text: string) => ({ error: text });

/** A ceiling on all API traffic per address, so one client cannot flood the server. */
export const apiLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limitMessage('Too many requests from this connection. Please wait a few minutes.'),
});

/** A lower ceiling on anything that writes, uploads or calls the AI. */
export const writeLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS',
  message: limitMessage('Too many changes from this connection. Please wait a few minutes.'),
});

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Cross-site request forgery guard. Browsers send Origin (and Sec-Fetch-Site)
 * with every cross-site write; anything not from the site itself is refused.
 * Requests without either header (curl, server-to-server) carry no cookies a
 * visitor didn't choose to send, so they are allowed.
 */
export function sameOriginWrites(allowedOrigin: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!UNSAFE.has(req.method)) return next();
    const origin = req.get('Origin');
    // The page's own address is always fine (on Vercel each preview deployment
    // has its own address, served by this same API).
    const ownOrigin = `${req.protocol}://${req.get('host')}`;
    if (origin && origin !== allowedOrigin && origin !== ownOrigin)
      return next(new HttpError(403, 'Request origin not allowed.'));
    const site = req.get('Sec-Fetch-Site');
    if (site && site !== 'same-origin' && site !== 'same-site' && site !== 'none')
      return next(new HttpError(403, 'Cross-site requests are not allowed.'));
    next();
  };
}

/**
 * API responses carry private data (your account, your birds), so by default
 * nothing is stored by the browser or any cache in between. Routes that serve
 * public files set their own Cache-Control.
 */
export function noStore(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

/**
 * Locks an account for a while after repeated wrong passwords, whatever
 * address the guesses come from (per-address limits alone don't stop a
 * spread-out attack). Kept in memory: a restart clears it, which is acceptable.
 */
const FAIL_WINDOW = 15 * 60 * 1000;
const MAX_FAILS = 8;
const LOCK_FOR = 15 * 60 * 1000;
const failures = new Map<string, { count: number; first: number; lockedUntil: number }>();

export function assertNotLocked(account: string) {
  const entry = failures.get(account);
  if (!entry || entry.lockedUntil <= Date.now()) return;
  const minutes = Math.ceil((entry.lockedUntil - Date.now()) / 60000);
  throw new HttpError(
    429,
    `Too many wrong passwords for this account. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
  );
}

export function recordFailure(account: string) {
  const now = Date.now();
  if (failures.size > 10000)
    for (const [key, e] of failures)
      if (e.lockedUntil <= now && now - e.first > FAIL_WINDOW) failures.delete(key);
  const entry = failures.get(account);
  if (!entry || now - entry.first > FAIL_WINDOW) {
    failures.set(account, { count: 1, first: now, lockedUntil: 0 });
    return;
  }
  entry.count += 1;
  if (entry.count >= MAX_FAILS) entry.lockedUntil = now + LOCK_FOR;
}

export const clearFailures = (account: string) => failures.delete(account);

/** Common passwords that pass a length check but are guessed first. */
const COMMON = new Set([
  '1234567890',
  '12345678910',
  '123456789a',
  '0987654321',
  '1q2w3e4r5t',
  '1qaz2wsx3edc',
  'qwertyuiop',
  'qwerty1234',
  'qwerty12345',
  'asdfghjkl1',
  'password12',
  'password123',
  'password1234',
  'passw0rd123',
  'iloveyou12',
  'iloveyou123',
  'welcome123',
  'abc1234567',
  'abcdefghij',
  'administrator',
  'admin12345',
  'admin123456',
  'admin@12345678',
  'letmein123',
  'football123',
  'pigeon1234',
  'pigeons123',
  'avigen1234',
  'avigen12345',
]);

/** Returns a reason the password is too weak, or null if it is acceptable. */
export function weakPasswordReason(password: string, email?: string) {
  const lower = password.toLowerCase();
  if (password.length < 10) return 'Use at least 10 characters.';
  if (COMMON.has(lower)) return 'That password is too common. Choose something less predictable.';
  if (/^(.)\1+$/.test(password)) return 'Don’t repeat a single character.';
  if (/^\d+$/.test(password)) return 'Use more than just numbers.';
  const local = email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local))
    return 'Don’t use your email address in your password.';
  return null;
}

export function assertStrongPassword(password: string, email?: string) {
  const reason = weakPasswordReason(password, email);
  if (reason) throw new HttpError(400, reason);
}

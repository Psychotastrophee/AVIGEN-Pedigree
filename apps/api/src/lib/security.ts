import type { Express, NextFunction, Request, Response } from 'express';
import rateLimit, { type Options } from 'express-rate-limit';
import { HttpError } from './http.js';
import { createHash } from 'node:crypto';
import { counters, SharedStore } from './counters.js';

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

/**
 * A per-address limit whose counts live in the shared counters (see counters.ts),
 * so every server instance enforces the same total. `name` keeps each limit's
 * counts separate.
 */
export function sharedLimit(
  name: string,
  options: Pick<Options, 'windowMs' | 'limit'> &
    Partial<Pick<Options, 'skip'>> & { message: string },
) {
  return rateLimit({
    ...options,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: limitMessage(options.message),
    store: new SharedStore(`rl:${name}`),
  });
}

/**
 * A coarse ceiling on all API traffic per address, so one client cannot flood a
 * server instance. Kept in memory on purpose: it covers every request, including
 * each photo, and a database write per request would slow the whole site. The
 * limits that protect accounts, writes and costs below are shared.
 */
export const apiLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limitMessage('Too many requests from this connection. Please wait a few minutes.'),
});

/** A lower ceiling on anything that writes, uploads or calls the AI. */
export const writeLimit = sharedLimit('write', {
  windowMs: 15 * 60 * 1000,
  limit: 300,
  skip: (req) => req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS',
  message: 'Too many changes from this connection. Please wait a few minutes.',
});

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Cross-site request forgery guard. Browsers send Origin (and Sec-Fetch-Site)
 * with every cross-site write; anything not from the site itself is refused.
 * Requests without either header (curl, server-to-server) carry no cookies a
 * visitor didn't choose to send, so they are allowed.
 */
export function sameOriginWrites(allowedOrigin?: string) {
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
 * spread-out attack). The count is kept in the shared counters, so it holds
 * across server instances and restarts.
 */
const FAIL_WINDOW = 15 * 60 * 1000;
const MAX_FAILS = 8;
const LOCK_FOR = 15 * 60 * 1000;
const failKey = (account: string) => `fail:${account}`;

export async function assertNotLocked(account: string) {
  const entry = await counters().get(failKey(account));
  if (!entry || entry.hits < MAX_FAILS) return;
  const minutes = Math.max(1, Math.ceil((entry.resetAt.getTime() - Date.now()) / 60000));
  throw new HttpError(
    429,
    `Too many wrong passwords for this account. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
  );
}

export async function recordFailure(account: string) {
  const entry = await counters().hit(failKey(account), FAIL_WINDOW);
  // The lock runs for LOCK_FOR from the failure that triggered it.
  if (entry.hits === MAX_FAILS) {
    await counters().extend(failKey(account), new Date(Date.now() + LOCK_FOR));
    securityEvent('account_locked', { account: accountRef(account) });
  }
}

/**
 * Writes one JSON line per security event to the server log (Vercel keeps these
 * for the project owner), so attacks can be noticed. Never log passwords or tokens;
 * accounts are identified by accountRef, not the plain email address.
 */
export function securityEvent(event: string, details: Record<string, unknown> = {}) {
  if (process.env.NODE_ENV === 'test') return;
  console.warn(JSON.stringify({ security: event, at: new Date().toISOString(), ...details }));
}

/** A short, stable reference to an account for logs, without revealing the email. */
export const accountRef = (account: string) =>
  createHash('sha256').update(account.toLowerCase()).digest('hex').slice(0, 12);

export const clearFailures = (account: string) => counters().remove(failKey(account));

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
  // Long enough for the 15-character rule, but among the first guesses attackers try.
  'password1234567',
  'password12345678',
  'passwordpassword',
  'qwertyuiopasdfg',
  'qwertyuiopasdfgh',
  'abcdefghijklmno',
  'abcdefghijklmnop',
  'iloveyou1234567',
  'administrator123',
  'administrator1234',
  'letmein12345678',
  'pigeon123456789',
  'avigen123456789',
]);

/**
 * Shortest password accepted. NIST SP 800-63B rev. 4 asks for at least 15 characters
 * when the password is the only sign-in factor.
 */
export const PASSWORD_MIN = 15;

/** Returns a reason the password is too weak, or null if it is acceptable. */
export function weakPasswordReason(password: string, email?: string) {
  const lower = password.toLowerCase();
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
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

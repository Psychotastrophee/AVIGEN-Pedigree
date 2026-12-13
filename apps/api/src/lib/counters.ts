import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';
import { prisma } from './db.js';

/**
 * Shared hit counters for rate limits, account lockouts and the assistant's
 * daily ceiling.
 *
 * On a serverless host such as Vercel every request may run in a different,
 * short-lived instance, so counters kept in memory are split between instances
 * and wiped on every cold start: an attacker would simply get a fresh allowance.
 * Keeping them in the database gives every instance the same totals.
 */
export type Counter = { hits: number; resetAt: Date };

export interface CounterBackend {
  /** Adds one hit and returns the total; a window that has ended starts again from 1. */
  hit(key: string, windowMs: number): Promise<Counter>;
  get(key: string): Promise<Counter | null>;
  /** Moves the end of the current window (used to lock an account from the last failure). */
  extend(key: string, resetAt: Date): Promise<void>;
  remove(key: string): Promise<void>;
  /** Takes one hit back (express-rate-limit calls this for skipped requests). */
  undo(key: string): Promise<void>;
}

const database: CounterBackend = {
  async hit(key, windowMs) {
    // One atomic statement, so concurrent requests can't both slip under the limit.
    // Times are UTC without a zone, like every other Prisma DateTime column.
    const rows = await prisma.$queryRaw<Counter[]>`
      INSERT INTO "RateLimitCounter" ("key", "hits", "resetAt")
      VALUES (${key}, 1, timezone('UTC', now()) + (${windowMs}::int * INTERVAL '1 millisecond'))
      ON CONFLICT ("key") DO UPDATE SET
        "hits" = CASE WHEN "RateLimitCounter"."resetAt" <= timezone('UTC', now())
                      THEN 1 ELSE "RateLimitCounter"."hits" + 1 END,
        "resetAt" = CASE WHEN "RateLimitCounter"."resetAt" <= timezone('UTC', now())
                         THEN EXCLUDED."resetAt" ELSE "RateLimitCounter"."resetAt" END
      RETURNING "hits", "resetAt"`;
    return rows[0];
  },
  async get(key) {
    const row = await prisma.rateLimitCounter.findUnique({ where: { key } });
    return row && row.resetAt > new Date() ? { hits: row.hits, resetAt: row.resetAt } : null;
  },
  async extend(key, resetAt) {
    await prisma.rateLimitCounter.updateMany({ where: { key }, data: { resetAt } });
  },
  async remove(key) {
    await prisma.rateLimitCounter.deleteMany({ where: { key } });
  },
  async undo(key) {
    await prisma.$executeRaw`
      UPDATE "RateLimitCounter" SET "hits" = GREATEST("hits" - 1, 0) WHERE "key" = ${key}`;
  },
};

/** The same behaviour in memory, for unit tests that run without a database. */
export function memoryBackend(): CounterBackend {
  const map = new Map<string, Counter>();
  const live = (key: string) => {
    const c = map.get(key);
    return c && c.resetAt.getTime() > Date.now() ? c : null;
  };
  return {
    async hit(key, windowMs) {
      const c = live(key) ?? { hits: 0, resetAt: new Date(Date.now() + windowMs) };
      c.hits += 1;
      map.set(key, c);
      return { ...c };
    },
    async get(key) {
      const c = live(key);
      return c ? { ...c } : null;
    },
    async extend(key, resetAt) {
      const c = map.get(key);
      if (c) c.resetAt = resetAt;
    },
    async remove(key) {
      map.delete(key);
    },
    async undo(key) {
      const c = map.get(key);
      if (c) c.hits = Math.max(0, c.hits - 1);
    },
  };
}

let backend: CounterBackend = database;
export const counters = () => backend;
/** Tests only: swap the database for memory. */
export function useCounterBackend(next: CounterBackend) {
  backend = next;
}

/** A Store for express-rate-limit that keeps its counts in the shared counters. */
export class SharedStore implements Store {
  private windowMs = 60_000;
  /** Counts are shared between instances, not local to this one. */
  localKeys = false;
  constructor(public prefix: string) {}
  init(options: Options) {
    this.windowMs = options.windowMs;
  }
  async increment(key: string): Promise<ClientRateLimitInfo> {
    const c = await counters().hit(`${this.prefix}:${key}`, this.windowMs);
    return { totalHits: c.hits, resetTime: c.resetAt };
  }
  async decrement(key: string) {
    await counters().undo(`${this.prefix}:${key}`);
  }
  async resetKey(key: string) {
    await counters().remove(`${this.prefix}:${key}`);
  }
}

/** Deletes counters whose window has ended (called by the daily cleanup job). */
export async function removeExpiredCounters() {
  const { count } = await prisma.rateLimitCounter.deleteMany({
    where: { resetAt: { lte: new Date() } },
  });
  return count;
}

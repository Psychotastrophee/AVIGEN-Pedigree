import { prisma } from './db.js';
import { HttpError } from './http.js';

/**
 * Ceilings that stop one account (or many free accounts together) from filling
 * the database, which would take the site down for everyone. Photos are the
 * big item: they are stored in the database (see storage.ts), and the hosted
 * database has a fixed size.
 */
const MB = 1024 * 1024;
const fromEnv = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
/** Photo bytes one member may store (their birds' photos plus their profile photo). */
export const userStorageLimit = () => fromEnv('USER_STORAGE_MB', 50) * MB;
/** Photo bytes the whole site may store, kept well under the database plan's size. */
export const siteStorageLimit = () => fromEnv('SITE_STORAGE_MB', 350) * MB;

/** Throws when adding `incoming` bytes would pass the member's or the site's allowance. */
export async function assertStorageRoom(ownerId: string | null, incoming: number) {
  const [{ bytes: site }] = await prisma.$queryRaw<{ bytes: bigint }[]>`
    SELECT COALESCE(SUM(octet_length("data")), 0)::bigint AS bytes FROM "StoredFile"`;
  if (Number(site) + incoming > siteStorageLimit())
    throw new HttpError(
      507,
      'Photo storage on AVIGEN is full at the moment. Please try again later or contact the team.',
    );
  if (!ownerId) return; // administrators' uploads only count towards the site total
  const [{ bytes: own }] = await prisma.$queryRaw<{ bytes: bigint }[]>`
    SELECT COALESCE(SUM(octet_length(f."data")), 0)::bigint AS bytes
    FROM "StoredFile" f
    WHERE f."key" IN (
      SELECT i."fileName" FROM "BirdImage" i JOIN "Bird" b ON b."id" = i."birdId"
      WHERE b."ownerId" = ${ownerId}
      UNION
      SELECT u."avatarFile" FROM "User" u WHERE u."id" = ${ownerId} AND u."avatarFile" IS NOT NULL
    )`;
  if (Number(own) + incoming > userStorageLimit())
    throw new HttpError(
      413,
      `Your photos have reached the ${Math.round(userStorageLimit() / MB)} MB allowance. Remove some photos before adding more.`,
    );
}

/** Most records of each kind one member may keep. */
export const RECORD_LIMITS = {
  birds: 2000,
  collections: 200,
  breedingPairs: 1000,
  simulations: 500,
} as const;

export function assertBelow(count: number, limit: number, what: string) {
  if (count >= limit)
    throw new HttpError(
      400,
      `You have reached the limit of ${limit} ${what}. Remove some before adding more.`,
    );
}

/**
 * One-off move of the old local SQLite database (prisma/avigen.db) into the
 * hosted Postgres database named by DATABASE_URL. Run once, after
 * `npm run db:migrate` has created the empty tables:
 *
 *   npm run db:copy-sqlite              (refuses if Postgres already has users)
 *   npm run db:copy-sqlite -- --replace (empties Postgres first)
 *
 * Files in uploads/ (bird and profile photos) are copied into StoredFile too.
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { config } from 'dotenv';
import { Prisma, PrismaClient } from '@prisma/client';

config({ path: resolve(import.meta.dirname, '../.env'), quiet: true });
const sqlitePath = resolve(import.meta.dirname, '../prisma/avigen.db');
const uploadsDir = resolve(import.meta.dirname, '../uploads');
const replace = process.argv.includes('--replace');

// Parents before children, so every foreign key points at a row already copied.
const ORDER = [
  'User',
  'Session',
  'Species',
  'Breed',
  'Bird',
  'BirdAlias',
  'BirdImage',
  'PedigreeSource',
  'RaceResult',
  'GeneticRule',
  'BirdGenotype',
  'Collection',
  'CollectionBird',
  'BreedingPair',
  'Clutch',
  'Offspring',
  'Simulation',
  'AuditLog',
  'BirdRequest',
] as const;

const prisma = new PrismaClient();
const delegate = (model: string) =>
  (prisma as unknown as Record<string, { createMany: (a: object) => Promise<{ count: number }> }>)[
    model[0].toLowerCase() + model.slice(1)
  ];

/** SQLite keeps dates as milliseconds, booleans as 0/1 and JSON as text. */
function convert(value: unknown, type: string) {
  if (value === null || value === undefined) return null;
  switch (type) {
    case 'DateTime':
      return new Date(
        typeof value === 'number' || /^\d+$/.test(String(value)) ? Number(value) : String(value),
      );
    case 'Boolean':
      return value === 1 || value === true || value === '1' || value === 'true';
    case 'Json':
      return typeof value === 'string' ? JSON.parse(value) : value;
    case 'Int':
    case 'Float':
      return Number(value);
    case 'Bytes':
      return new Uint8Array(value as Uint8Array);
    default:
      return value;
  }
}

async function main() {
  if (!existsSync(sqlitePath)) throw new Error(`No SQLite database at ${sqlitePath}`);
  if (!process.env.DATABASE_URL?.startsWith('postgres'))
    throw new Error('DATABASE_URL must point at the Postgres database.');

  const users = await prisma.user.count();
  if (users && !replace)
    throw new Error(
      `Postgres already has ${users} user(s). Re-run with --replace to empty it first.`,
    );
  if (replace) {
    const tables = [...ORDER, 'StoredFile'].map((t) => `"${t}"`).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE ${tables} CASCADE`);
    console.log('Emptied the Postgres tables.');
  }

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  for (const name of ORDER) {
    const model = Prisma.dmmf.datamodel.models.find((m) => m.name === name)!;
    const columns = model.fields.filter((f) => f.kind === 'scalar' || f.kind === 'enum');
    const rows = sqlite.prepare(`SELECT * FROM "${name}"`).all() as Record<string, unknown>[];
    const data = rows.map((row) =>
      Object.fromEntries(columns.map((f) => [f.name, convert(row[f.name], f.type)])),
    );
    // A bird can point at parents copied later in the same table: insert them
    // without parents first, then fill the links in.
    const parents: { id: string; fatherId: unknown; motherId: unknown }[] = [];
    if (name === 'Bird')
      for (const b of data) {
        if (b.fatherId || b.motherId)
          parents.push({ id: b.id as string, fatherId: b.fatherId, motherId: b.motherId });
        b.fatherId = null;
        b.motherId = null;
      }
    if (data.length) await delegate(name).createMany({ data });
    for (const p of parents)
      await prisma.bird.update({
        where: { id: p.id },
        data: { fatherId: p.fatherId as string | null, motherId: p.motherId as string | null },
      });
    console.log(`${name.padEnd(16)} ${data.length}`);
  }
  sqlite.close();

  // Uploaded photos: stored under the same names the tables already use.
  const mime: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
  };
  const files: string[] = [];
  const walk = (dir: string) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (mime[extname(entry).toLowerCase()]) files.push(full);
    }
  };
  walk(uploadsDir);
  for (const full of files) {
    // Avatars were kept in uploads/avatars but the User table stores only the file name.
    const key = relative(uploadsDir, full).split(/[\\/]/).pop()!;
    await prisma.storedFile.create({
      data: {
        key,
        mimeType: mime[extname(full).toLowerCase()],
        data: new Uint8Array(readFileSync(full)),
      },
    });
  }
  console.log(`${'Uploaded files'.padEnd(16)} ${files.length}`);
  console.log('Done.');
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

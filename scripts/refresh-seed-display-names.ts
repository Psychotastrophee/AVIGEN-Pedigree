import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';

/**
 * Applies source-checked corrections to seeded birds in an existing database.
 * Entries run in file order, so a later entry can build on an earlier one.
 * An entry is applied only while the bird still carries the `previous` name,
 * so records an administrator has already edited are never overwritten.
 */
type Correction = {
  key: string;
  previous: string;
  display: string;
  previousRing?: string;
  ringNumber?: string;
  set?: Partial<Record<'loft' | 'color' | 'notes' | 'region' | 'country', string>>;
};

const prisma = new PrismaClient();
const fixes = JSON.parse(
  readFileSync('data/sample-data/display-name-corrections.json', 'utf8'),
) as Correction[];

async function main() {
  let updated = 0,
    skipped = 0;
  for (const item of fixes) {
    const id = `seed-${item.key}`;
    const bird = await prisma.bird.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        ringNumber: true,
        loft: true,
        color: true,
        notes: true,
        region: true,
        country: true,
      },
    });
    if (!bird || bird.name !== item.previous) {
      skipped++;
      continue;
    }
    const ringChange =
      item.ringNumber && bird.ringNumber === item.previousRing
        ? { ringNumber: item.ringNumber }
        : {};
    const nameChanged = item.display !== item.previous;
    const fieldsChanged = Object.entries(item.set ?? {}).some(
      ([field, value]) => bird[field as keyof typeof bird] !== value,
    );
    if (!nameChanged && !('ringNumber' in ringChange) && !fieldsChanged) {
      skipped++;
      continue;
    }
    await prisma.$transaction([
      prisma.bird.update({
        where: { id },
        data: { name: item.display, ...ringChange, ...(item.set ?? {}) },
      }),
      ...(nameChanged
        ? [
            prisma.birdAlias.upsert({
              where: { birdId_name: { birdId: id, name: item.previous } },
              create: { birdId: id, name: item.previous },
              update: {},
            }),
          ]
        : []),
    ]);
    updated++;
  }
  console.log(
    `Applied ${updated} seed corrections; skipped ${skipped} missing, already applied or admin-edited records. Birds added by users were not modified.`,
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

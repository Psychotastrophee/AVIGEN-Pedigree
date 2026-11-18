import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
const prisma = new PrismaClient();
const fixes = JSON.parse(
  readFileSync('data/sample-data/display-name-corrections.json', 'utf8'),
) as Array<{ key: string; previous: string; display: string }>;
async function main() {
  let updated = 0,
    skipped = 0;
  for (const item of fixes) {
    const id = `seed-${item.key}`;
    const bird = await prisma.bird.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!bird || bird.name !== item.previous) {
      skipped++;
      continue;
    }
    await prisma.$transaction([
      prisma.bird.update({ where: { id }, data: { name: item.display } }),
      prisma.birdAlias.upsert({
        where: { birdId_name: { birdId: id, name: item.previous } },
        create: { birdId: id, name: item.previous },
        update: {},
      }),
    ]);
    updated++;
  }
  console.log(
    `Refreshed ${updated} seed names; skipped ${skipped} missing or already edited records. Existing user bird names were not modified.`,
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

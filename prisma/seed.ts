import 'dotenv/config';
import {
  PrismaClient,
  type Sex,
  Visibility,
  VerificationStatus,
  InheritanceType,
} from '@prisma/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const prisma = new PrismaClient();
type SourceBird = {
  key: string;
  ringNumber: string;
  name: string;
  sex: 'MALE' | 'FEMALE' | 'UNKNOWN';
  page: number;
  father?: string;
  mother?: string;
  color?: string;
  pattern?: string;
  country?: string;
  region?: string;
  loft?: string;
  notes?: string;
  reviewRequired?: boolean;
};
async function main() {
  const species = await prisma.species.upsert({
    where: { name: 'Rock pigeon' },
    create: { name: 'Rock pigeon', scientificName: 'Columba livia' },
    update: {},
  });
  await prisma.breed.upsert({
    where: { speciesId_name: { speciesId: species.id, name: 'Racing homer' } },
    create: { name: 'Racing homer', speciesId: species.id },
    update: {},
  });
  for (const rule of [
    {
      ruleKey: 'recessive-red',
      title: 'Recessive red (E locus)',
      inheritance: InheritanceType.AUTOSOMAL_RECESSIVE,
      description:
        'Autosomal recessive e allele; two copies required to express recessive red. Other colour and pattern genes are not modelled.',
      sourceUrl: 'https://omia.org/OMIA002190/8932/',
    },
    {
      ruleKey: 'dilute',
      title: 'Dilute (Z-linked)',
      inheritance: InheritanceType.Z_LINKED_RECESSIVE,
      description:
        'Z-linked dilute allele; male pigeons are ZZ, females ZW. This single-locus engine does not predict linked colour combinations.',
      sourceUrl: 'https://learn.genetics.utah.edu/content/pigeons/dilute/',
    },
  ])
    await prisma.geneticRule.upsert({
      where: { ruleKey: rule.ruleKey },
      create: { ...rule, speciesId: species.id },
      update: { ...rule },
    });
  const file = JSON.parse(
    readFileSync(resolve('data/sample-data/pedigree-transcriptions.json'), 'utf8'),
  ) as { birds: SourceBird[] };
  const ids = new Map<string, string>();
  // First pass: create all identities; no invented genotype values.
  for (const entry of file.birds) {
    // Stable source-key IDs keep repeat seed runs idempotent.
    const id = `seed-${entry.key}`;
    const existing = await prisma.bird.findUnique({ where: { id } });
    const data = {
      name: entry.name,
      ringNumber: entry.ringNumber,
      sex: entry.sex as Sex,
      color: entry.color ?? null,
      pattern: entry.pattern ?? null,
      country: entry.country ?? null,
      region: entry.region ?? null,
      loft: entry.loft ?? null,
      notes: entry.notes ?? null,
      speciesId: species.id,
      breed: 'Racing homer',
      visibility: entry.reviewRequired ? Visibility.PRIVATE : Visibility.PUBLIC,
      verificationStatus: entry.reviewRequired
        ? VerificationStatus.PENDING
        : VerificationStatus.VERIFIED,
    };
    if (!existing) await prisma.bird.create({ data: { id, ...data } });
    ids.set(entry.key, id);
    await prisma.pedigreeSource.upsert({
      where: {
        birdId_fileName_page: { birdId: id, fileName: 'INFO_COMBINED.pdf', page: entry.page },
      },
      create: {
        birdId: id,
        fileName: 'INFO_COMBINED.pdf',
        page: entry.page,
        sourceNote:
          'Manually transcribed from visible pedigree diagram; check the original page for context. Genotypes not supplied.',
        verified: true,
      },
      update: {},
    });
  }
  // Second pass: link relationships after both parents exist; preserve existing admin changes on rerun.
  for (const entry of file.birds) {
    const id = ids.get(entry.key)!;
    const bird = await prisma.bird.findUniqueOrThrow({ where: { id } });
    const fatherId = entry.father ? ids.get(entry.father) : undefined,
      motherId = entry.mother ? ids.get(entry.mother) : undefined;
    if ((fatherId && !bird.fatherId) || (motherId && !bird.motherId))
      await prisma.bird.update({
        where: { id },
        data: {
          ...(fatherId && !bird.fatherId ? { fatherId } : {}),
          ...(motherId && !bird.motherId ? { motherId } : {}),
        },
      });
  }
  for (const result of [
    {
      birdId: 'seed-hera',
      eventName: 'PANO AQIL Racing Pigeon Club — Race 1',
      position: 5,
      totalEntrants: 650,
      distanceKm: 132,
      notes: 'Source page 4, 2025–2026 season; printed speed 1325.7 m/min.',
    },
    {
      birdId: 'seed-hera',
      eventName: 'PANO AQIL Racing Pigeon Club — Race 2',
      position: 5,
      totalEntrants: 550,
      distanceKm: 200,
      notes: 'Source page 4, 2025–2026 season; printed speed 1194.4 m/min.',
    },
  ]) {
    if (
      (await prisma.raceResult.count({
        where: { birdId: result.birdId, eventName: result.eventName },
      })) === 0
    )
      await prisma.raceResult.create({ data: result });
  }
  console.log(
    `Seeded ${file.birds.length} pedigree identities, source citations, and 2 reviewed inheritance rules.`,
  );
}
main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

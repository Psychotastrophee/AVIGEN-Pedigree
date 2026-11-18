// Carefully scoped, deterministic single-locus pigeon inheritance.
// For major color, pattern, epistasis and linked loci, no combined phenotype is claimed.
import type { GeneticsResult, GeneticsOutcome } from '@avigen/shared';

const redSource = {
  title: 'OMIA: recessive red in Columba livia',
  url: 'https://omia.org/OMIA002190/8932/',
};
const diluteSource = {
  title: 'University of Utah: Dilute (Z-linked)',
  url: 'https://learn.genetics.utah.edu/content/pigeons/dilute/',
};
const limits =
  'Single-locus theoretical probabilities; independent of other loci, viability and sampling variation. Not a guarantee for any clutch.';

export function simulate(
  ruleKey: string,
  sireGenotype: string,
  damGenotype: string,
): GeneticsResult {
  if (ruleKey === 'recessive-red') {
    const allowed = ['E/E', 'E/e', 'e/e'];
    const base = {
      status: 'calculated' as const,
      ruleKey,
      title: 'Recessive red (autosomal)',
      assumptions: [
        limits,
        'E = non-recessive-red allele, e = recessive-red allele. Only e/e expresses recessive red; other color loci can affect the rest of the phenotype.',
      ],
      sources: [redSource],
      outcomes: [] as GeneticsOutcome[],
    };
    if (!allowed.includes(sireGenotype) || !allowed.includes(damGenotype))
      return {
        ...base,
        status: 'insufficient',
        reasons: [
          'Both parents require known E-locus genotypes: E/E, E/e, or e/e. Visible feather color alone does not determine carrier status.',
        ],
      };
    const sa = sireGenotype.split('/'),
      da = damGenotype.split('/');
    const counts = new Map<string, number>();
    for (const s of sa)
      for (const d of da) {
        const genotype = [s, d].sort((a, b) => (a === 'E' ? -1 : b === 'E' ? 1 : 0)).join('/');
        counts.set(genotype, (counts.get(genotype) ?? 0) + 1);
      }
    const outcomes: GeneticsOutcome[] = [];
    for (const [geno, count] of counts)
      for (const sex of ['MALE', 'FEMALE'] as const)
        outcomes.push({
          sex,
          genotype: geno,
          probability: (count / 4) * 50,
          carrier: geno === 'E/e',
          phenotype: geno === 'e/e' ? 'Recessive red' : 'Not recessive red (other loci unmodeled)',
        });
    return { ...base, outcomes: outcomes.sort((a, b) => b.probability - a.probability) };
  }
  if (ruleKey === 'dilute') {
    const sireAllowed = ['D/D', 'D/d', 'd/d'],
      damAllowed = ['D/W', 'd/W'];
    const base = {
      status: 'calculated' as const,
      ruleKey,
      title: 'Dilute (Z-linked)',
      assumptions: [
        limits,
        'Male pigeon: ZZ. Female pigeon: ZW. D (non-dilute) dominates d (dilute). Sons receive maternal Z; daughters receive maternal W. This calculator does not model genetic linkage to the color locus.',
      ],
      sources: [diluteSource],
      outcomes: [] as GeneticsOutcome[],
    };
    if (!sireAllowed.includes(sireGenotype) || !damAllowed.includes(damGenotype))
      return {
        ...base,
        status: 'insufficient',
        reasons: [
          'Male parent needs D/D, D/d or d/d. Female parent needs D/W or d/W. Other/unknown combinations cannot be predicted reliably.',
        ],
      };
    const paternal = sireGenotype.split('/'),
      maternal = damGenotype[0];
    const accum = new Map<string, GeneticsOutcome>();
    for (const s of paternal) {
      const son = [s, maternal].sort((a, b) => (a === 'D' ? -1 : b === 'D' ? 1 : 0)).join('/');
      const daughter = `${s}/W`;
      for (const [sex, geno] of [
        ['MALE', son],
        ['FEMALE', daughter],
      ] as const) {
        const key = sex + geno;
        const dilute = sex === 'MALE' ? geno === 'd/d' : geno === 'd/W';
        const old = accum.get(key);
        if (old) old.probability += 25;
        else
          accum.set(key, {
            sex,
            genotype: geno,
            probability: 25,
            carrier: sex === 'MALE' && geno === 'D/d',
            phenotype: dilute ? 'Dilute intensity' : 'Non-dilute intensity',
          });
      }
    }
    return {
      ...base,
      outcomes: [...accum.values()].sort(
        (a, b) => a.sex.localeCompare(b.sex) || b.probability - a.probability,
      ),
    };
  }
  return {
    status: 'insufficient',
    ruleKey,
    title: 'Unsupported rule',
    assumptions: [],
    sources: [],
    reasons: ['No reviewed genetics calculator exists for this locus.'],
    outcomes: [],
  };
}

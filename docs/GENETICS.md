# Source-based genetics engine (pigeons first)

## Supported model A — recessive red

- Source: [OMIA:002190/8932](https://omia.org/OMIA002190/8932/)
- Trait: autosomal recessive recessive-red phenotype, classical E locus (real-world locus contains allelic diversity)
- Calculator's simplified alleles: `E` = not-recessive-red, `e` = recessive-red
- Accepted genotypes: sire `E/E`, `E/e`, `e/e`; dam same.
- e/e expresses recessive red. E/E and E/e are labeled **"Not recessive red (other loci unmodeled)"**. E/e is shown as a carrier.
- Example E/e × E/e → 25% E/E, 50% E/e, 25% e/e; displayed as male/female outcomes assuming a 50:50 sex ratio.

## Supported model B — dilute

- Source: [University of Utah — Dilute](https://learn.genetics.utah.edu/content/pigeons/dilute/)
- Trait: Z-linked recessive dilution (D = non-dilute, d = dilute).
- Male (ZZ) accepted: D/D, D/d, d/d.
- Female (ZW) accepted: D/W, d/W.
- Sons inherit sire Z + dam Z. Daughters inherit sire Z + dam W.
- Example D/d cock × d/W hen → 25% D/d non-dilute male carrier, 25% d/d dilute male, 25% D/W non-dilute female, 25% d/W dilute female.
- The source describes additional dilute alleles ('pale' and 'extreme dilute'); those are **not** implemented. The calculator must not generalize its two-allele simplification to those variants.

## Assumptions and safe behavior

- Expected sex ratio 50% male and 50% female; individual clutch sex ratios vary.
- Inputs must be **genotypes** backed by breeder evidence or justified hypothesis, not just visible color.
- If genotype is unknown, return `status: insufficient`, `outcomes: []`, and a reason.
- Do not combine independently calculated color/dilute odds: both loci can reside on the Z chromosome and are genetically linked.
- No joint multi-locus phenotype, epistasis, lethality, health, racing performance, or bloodline scoring is inferred.
- Percentages sum to 100% of hypothetical offspring and are not promised as actual outcomes of a small clutch.

## Sources

1. https://learn.genetics.utah.edu/content/pigeons/sexlinkage/
2. https://learn.genetics.utah.edu/content/pigeons/dilute/
3. https://omia.org/OMIA002190/8932/
4. https://pmc.ncbi.nlm.nih.gov/articles/PMC3990261/

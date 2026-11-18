import { ExternalLink, BookOpen, Dna, GitBranch, AlertCircle } from 'lucide-react';
import { SectionHeader } from '../components/Common';
const references = [
  {
    name: 'University of Utah — Pigeon Breeding: Genetics at Work',
    url: 'https://learn.genetics.utah.edu/content/pigeons/',
  },
  {
    name: 'University of Utah — Sex Linkage',
    url: 'https://learn.genetics.utah.edu/content/pigeons/sexlinkage/',
  },
  {
    name: 'University of Utah — Dilute',
    url: 'https://learn.genetics.utah.edu/content/pigeons/dilute/',
  },
  { name: 'OMIA — Recessive red in Columba livia', url: 'https://omia.org/OMIA002190/8932/' },
  {
    name: 'Domyan et al. — Epistatic and combinatorial effects (2014)',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3990261/',
  },
];
export default function GeneticsGuide() {
  return (
    <div className="page">
      <SectionHeader
        eyebrow="THE KNOWLEDGE BASE"
        title="Understand the inheritance"
        description="A breeder-friendly introduction to pedigree records, genotype probabilities, and honest scientific limitations."
      />
      <div className="guide-grid">
        <article className="article-card">
          <div className="guide-section">
            <BookOpen className="guide-section-icon" />
            <h2>Phenotype vs. genotype</h2>
            <p>
              <strong>Phenotype</strong> is what you can observe, like the color and wing pattern.{' '}
              <strong>Genotype</strong> describes the underlying alleles a bird carries. Many
              recessive traits can be invisible in a carrier.
            </p>
          </div>
          <div className="guide-section">
            <Dna className="guide-section-icon" />
            <h2>Autosomal recessive red</h2>
            <p>
              The classical E color locus includes recessive red alleles. A pigeon with two
              recessive copies can display recessive red even when other loci influence its
              underlying pattern. For a single heterozygous pairing, E/e × E/e, genotypes are
              expected in a 1:2:1 ratio.
            </p>
            <div className="punnett">
              <div />
              <b>E</b>
              <b>e</b>
              <b>E</b>
              <span>E/E</span>
              <span>E/e</span>
              <b>e</b>
              <span>E/e</span>
              <span className="highlight">e/e</span>
            </div>
            <p className="guide-caption">
              This shows one gene only, not the full appearance of the offspring.
            </p>
          </div>
          <div className="guide-section">
            <GitBranch className="guide-section-icon" />
            <h2>Z-linked inheritance in pigeons</h2>
            <p>
              Unlike mammals with XY males, pigeons have ZZ males and ZW females. A female has one
              copy of a Z-linked gene. A male inherits a Z chromosome from both parents; a female
              inherits her Z chromosome from her father. The <em>dilute</em> mutation is Z-linked
              and recessive.
            </p>
          </div>
          <div className="guide-section">
            <AlertCircle className="guide-section-icon" />
            <h2>What AVIGEN does not predict</h2>
            <p>
              Racing speed, survival, genetic health, and complete plumage color cannot be computed
              from an incomplete pedigree or a single-locus model. Color and dilute loci can be
              linked; independence between them must not be assumed. Unknown genotype is not the
              same as wild-type genotype.
            </p>
          </div>
        </article>
        <aside className="profile-sidebar">
          <div className="sidebar-card">
            <h3>Reference materials</h3>
            <p>
              AVIGEN's initial genetics engine uses documented resources, not fabricated
              probabilities.
            </p>
            {references.map((r) => (
              <a
                className="guide-reference"
                key={r.url}
                href={r.url}
                target="_blank"
                rel="noreferrer"
              >
                {r.name}
                <ExternalLink size={14} />
              </a>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

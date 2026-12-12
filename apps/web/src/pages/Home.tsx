import { Link } from 'react-router-dom';
import { ArrowRight, FlaskConical, GitBranch, Percent, NotebookPen } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { get, type Paginated, type BirdSummary } from '../lib/api';
import { MAX_GENERATIONS } from '../lib/pedigreeLayout';
import { BirdCard } from '../components/Common';
import FeaturedPedigree from '../components/FeaturedPedigree';
import { useCountUp, useReveal } from '../lib/motion';

const features = [
  {
    icon: GitBranch,
    title: 'Pedigree explorer',
    text: `Follow sire and dam lines up to ${MAX_GENERATIONS} generations. Repeated ancestors are flagged, and gaps in the record are shown as gaps.`,
    to: '/birds',
    cta: 'Browse the directory',
  },
  {
    icon: Percent,
    title: 'Inbreeding at a glance',
    text: 'Every pedigree reports its coefficient of inbreeding, the ancestors sire and dam share, and how complete the record is.',
    to: '/birds?hasPedigree=true',
    cta: 'See birds with pedigrees',
  },
  {
    icon: FlaskConical,
    title: 'Pairing lab',
    text: 'Offspring odds for recessive red and Z-linked dilute, keeping carriers, visual birds and unknowns apart.',
    to: '/simulator',
    cta: 'Open the pairing lab',
  },
  {
    icon: NotebookPen,
    title: 'Your private loft',
    text: 'Keep your own birds, collections, pairs and clutches private, then submit records for review when ready.',
    to: '/dashboard',
    cta: 'Go to my aviary',
  },
];

export default function Home() {
  const { data: recent } = useQuery({
    queryKey: ['home-birds'],
    queryFn: () => get<Paginated<BirdSummary>>('/birds?pageSize=4'),
  });
  const { data: withParents } = useQuery({
    queryKey: ['home-with-parents'],
    queryFn: () => get<Paginated<BirdSummary>>('/birds?hasPedigree=true&pageSize=5'),
  });
  const total = useCountUp(recent?.total);
  const withParentsTotal = useCountUp(withParents?.total);
  const generations = useCountUp(MAX_GENERATIONS, 700);
  const featuresRef = useReveal<HTMLDivElement>();
  const recentRef = useReveal<HTMLDivElement>();

  return (
    <>
      <section className="home-hero">
        <div>
          <span className="eyebrow">Pigeon pedigrees &amp; breeding genetics</span>
          <h1 className="hero-title">
            Stop the genetic guess<span className="text-accent">.</span>
          </h1>
          <p className="hero-lede">
            Trace verified racing pigeon bloodlines, check how closely a pair is related before you
            breed it, and see the documented inheritance odds for the next round.
          </p>
          <div className="hero-actions">
            <Link className="button button-dark" to="/birds">
              Explore the directory <ArrowRight size={16} />
            </Link>
            <Link className="button button-outline" to="/simulator">
              Try the pairing lab
            </Link>
          </div>
          <dl className="hero-stats">
            <div>
              <dt>Verified birds</dt>
              <dd className="tabular">{total ?? '–'}</dd>
            </div>
            <div>
              <dt>With recorded parents</dt>
              <dd className="tabular">{withParentsTotal ?? '–'}</dd>
            </div>
            <div>
              <dt>Generations traceable</dt>
              <dd className="tabular">{generations}</dd>
            </div>
          </dl>
        </div>
        {withParents && !withParents.items.length ? null : (
          <FeaturedPedigree birds={withParents?.items} />
        )}
      </section>

      <section className="home-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">What you can do</span>
            <h2>Every record connected.</h2>
          </div>
        </div>
        <div className="feature-grid" ref={featuresRef}>
          {features.map(({ icon: Icon, title, text, to, cta }) => (
            <article className="feature-tile" key={title}>
              <div className="feature-icon">
                <Icon size={21} />
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
              <Link to={to} className="text-link">
                {cta} <ArrowRight size={14} />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">From the archive</span>
            <h2>Recently added birds</h2>
          </div>
          <Link to="/birds" className="text-link">
            View all birds <ArrowRight size={14} />
          </Link>
        </div>
        <div className="recent-grid" ref={recentRef}>
          {recent
            ? recent.items.map((b) => <BirdCard key={b.id} bird={b} />)
            : [0, 1, 2, 3].map((n) => <div key={n} className="skeleton skeleton-card" />)}
        </div>
        <div className="home-disclaimer">
          <strong>Genetics, explained.</strong> AVIGEN models documented pigeon inheritance, never
          guesses from photographs. A genotype nobody has recorded stays unknown.
          <Link to="/genetics">
            Read the guide <ArrowRight size={14} />
          </Link>
        </div>
      </section>
    </>
  );
}

import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Layers3, Waypoints, ShieldCheck, Bird } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { get, type Paginated, type BirdSummary } from '../lib/api';
import { BirdCard } from '../components/Common';
import PedigreeHero from '../components/PedigreeHero';
export default function Home() {
  const { data } = useQuery({
    queryKey: ['home-birds'],
    queryFn: () => get<Paginated<BirdSummary>>('/birds?pageSize=4'),
  });
  return (
    <>
      <section className="hero-grid">
        <div className="hero-left">
          <div>
            <div className="eyebrow">
              <span className="orange-star">✳</span> BREED WITH EVIDENCE, NOT ASSUMPTIONS
            </div>
            <h1 className="hero-head">
              STOP THE
              <br />
              <span className="strike-o">GENETIC</span>
              <br />
              GUESS<span className="text-orange">.</span>
            </h1>
            <p className="hero-description">
              Discover generations of remarkable racing pigeons, trace shared bloodlines, and
              understand the genetic possibilities of your next breeding pair.
            </p>
            <div className="hero-buttons">
              <Link className="button button-dark" to="/birds">
                Explore birds <ArrowUpRight size={18} />
              </Link>
              <Link className="text-link" to="/genetics">
                How it works <ArrowRight size={17} />
              </Link>
            </div>
          </div>
          <div className="orange-feature">
            <div className="feature-symbol">
              <Bird size={37} />
              <div>
                <strong>PEDIGREE INTELLIGENCE</strong>
                <small>Every ancestor has a story.</small>
              </div>
            </div>
            <div className="feature-metric">
              <span>
                05<span className="smaller">+</span>
              </span>
              <small>GENERATIONS TO EXPLORE</small>
            </div>
            <div className="orange-orbit o1" />
            <div className="orange-orbit o2" />
          </div>
        </div>
        <div className="hero-right">
          <PedigreeHero />
          <div className="folder-card pairing-home">
            <div className="eyebrow">NEXT GENERATION</div>
            <h2>Make your next pairing count.</h2>
            <p>
              Select a verified inheritance rule and see genotype odds for male and female
              offspring.
            </p>
            <div className="home-pair">
              <div>
                <span>SIRE</span>
                <strong>ZZ</strong>
              </div>
              <span className="pair-plus">+</span>
              <div>
                <span>DAM</span>
                <strong>ZW</strong>
              </div>
            </div>
            <Link className="button button-dark" to="/simulator">
              Open calculator <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </section>
      <section className="features-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">YOUR BREEDING WORKBENCH</div>
            <h2>Every record connected.</h2>
          </div>
          <Link to="/dashboard" className="text-link">
            Open my aviary <ArrowRight size={16} />
          </Link>
        </div>
        <div className="feature-grid">
          <div className="feature-tile">
            <div className="feature-icon">
              <Waypoints />
            </div>
            <h3>Trace the family tree</h3>
            <p>
              Follow the sire and dam through five generations. Open rich ancestor cards and uncover
              repeat bloodlines.
            </p>
          </div>
          <div className="feature-tile">
            <div className="feature-icon">
              <Layers3 />
            </div>
            <h3>Organize your loft</h3>
            <p>
              Manage private inventories, collections, pairings, clutches, and verified provenance
              for every bird.
            </p>
          </div>
          <div className="feature-tile">
            <div className="feature-icon">
              <ShieldCheck />
            </div>
            <h3>Trust the evidence</h3>
            <p>
              Each published record is reviewed by an administrator. Genetics calculations reveal
              their limitations.
            </p>
          </div>
        </div>
      </section>
      <section className="recent-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">FROM THE PEDIGREE ARCHIVE</div>
            <h2>Meet the bloodlines.</h2>
          </div>
          <Link to="/birds" className="text-link">
            Browse directory <ArrowRight size={16} />
          </Link>
        </div>
        <div className="recent-grid">
          {data?.items.map((b) => (
            <BirdCard key={b.id} bird={b} />
          ))}
          {!data && [0, 1, 2, 3].map((n) => <div key={n} className="skeleton skeleton-card" />)}
        </div>
        <div className="home-disclaimer">
          <strong>Genetics, explained.</strong> AVIGEN models documented pigeon inheritance, not
          guesses from photographs. Unknown parent genotypes always remain unknown.{' '}
          <Link to="/genetics">
            Read the guide <ArrowRight size={14} />
          </Link>
        </div>
      </section>
    </>
  );
}

import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { get, type Paginated, type BirdSummary } from '../lib/api';
import { MAX_GENERATIONS } from '../lib/pedigreeLayout';
import { useCountUp, useReveal } from '../lib/motion';
import { BirdCard } from '../components/Common';
import Hero from '../components/home/Hero';
import Showcase from '../components/home/Showcase';
import Bento from '../components/home/Bento';
import Portraits from '../components/home/Portraits';
import Faq from '../components/home/Faq';
import CtaBand from '../components/home/CtaBand';
import { FadeIn, SectionTitle } from '../components/home/motionKit';
import '../components/home/home.css';

function Stat({ value, label }: { value?: number; label: string }) {
  const shown = useCountUp(value, 1400);
  return (
    <div>
      <dt>{label}</dt>
      <dd className="tabular">{shown ?? '–'}</dd>
    </div>
  );
}

export default function Home() {
  // The largest page the API serves: recent birds, plus the countries on the map.
  const { data: recent } = useQuery({
    queryKey: ['home-birds'],
    queryFn: () => get<Paginated<BirdSummary>>('/birds?pageSize=48'),
  });
  const { data: withParents } = useQuery({
    queryKey: ['home-with-parents'],
    queryFn: () => get<Paginated<BirdSummary>>('/birds?hasPedigree=true&pageSize=1'),
  });
  const featured = withParents?.items[0];
  const recentRef = useReveal<HTMLDivElement>();

  return (
    <div className="home">
      <Hero featured={featured} />

      <FadeIn className="hx-stats">
        <dl>
          <Stat value={recent?.total} label="Verified birds" />
          <Stat value={withParents?.total} label="With recorded parents" />
          <Stat value={MAX_GENERATIONS} label="Generations traceable" />
        </dl>
      </FadeIn>

      <Showcase />
      <Bento birds={recent?.items} featured={featured} />
      <Portraits />

      <section className="hx-section">
        <SectionTitle
          title="Fresh in the *archive*"
          lede="The latest records published after review."
        />
        <div className="recent-grid" ref={recentRef}>
          {recent
            ? recent.items.slice(0, 4).map((b) => <BirdCard key={b.id} bird={b} />)
            : [0, 1, 2, 3].map((n) => <div key={n} className="skeleton skeleton-card" />)}
        </div>
        <div className="hx-more">
          <Link to="/birds" className="text-link">
            View all birds <ArrowRight size={14} />
          </Link>
        </div>
      </section>

      <Faq />
      <CtaBand />
    </div>
  );
}

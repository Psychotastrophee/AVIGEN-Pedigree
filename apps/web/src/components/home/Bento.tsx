import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, MousePointer2, ShieldCheck } from 'lucide-react';
import type { BirdSummary } from '../../lib/api';
import { EASE } from '../../lib/motion';
import { BrandMark } from '../BrandIdentity';
import { BirdDisc, WindowFrame } from './Decor';
import { CardLink, HomeCard } from './CardLink';
import { SectionTitle } from './motionKit';
import { COUNTRY_PINS, WORLD, WORLD_DOTS } from './worldMap';

const VIEW = { once: true, margin: '0px 0px -15% 0px' } as const;

type Pin = {
  country: string;
  x: number;
  y: number;
  bird: BirdSummary;
  count: number;
  label: boolean;
};

/** Pins for the countries published birds come from, with labels that never overlap. */
function usePins(birds: BirdSummary[] | undefined) {
  return useMemo(() => {
    const byCountry = new Map<string, BirdSummary[]>();
    for (const b of birds ?? []) {
      const country = b.country?.trim();
      if (country && COUNTRY_PINS[country])
        byCountry.set(country, [...(byCountry.get(country) ?? []), b]);
    }
    const pins: Pin[] = [...byCountry.entries()]
      .map(([country, list]) => {
        const [x, y] = COUNTRY_PINS[country];
        const bird = list.find((b) => b.color) ?? list[0];
        return { country, x, y, bird, count: list.length, label: false };
      })
      .sort((a, b) => b.count - a.count);
    // Label the busiest countries first; skip a label that would collide with one already placed.
    const placed: Pin[] = [];
    for (const pin of pins) {
      if (placed.every((p) => Math.abs(p.x - pin.x) > 9 || Math.abs(p.y - pin.y) > 5)) {
        pin.label = true;
        placed.push(pin);
      }
    }
    return pins;
  }, [birds]);
}

function WorldMap({ birds }: { birds?: BirdSummary[] }) {
  const pins = usePins(birds);
  return (
    <div className="bn-map" style={{ aspectRatio: `${WORLD.width} / ${WORLD.height}` }}>
      <svg viewBox={`0 0 ${WORLD.width} ${WORLD.height}`} aria-hidden="true">
        {WORLD_DOTS.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={0.2} />
        ))}
      </svg>
      {pins.map((pin, i) => (
        <motion.div
          key={pin.country}
          className={`bn-pin card-inner-link ${pin.label ? 'has-label' : ''}`}
          style={{
            left: `${(pin.x / WORLD.width) * 100}%`,
            top: `${(pin.y / WORLD.height) * 100}%`,
          }}
          initial={{ opacity: 0, y: -14, scale: 0.6 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={VIEW}
          transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.2 + i * 0.12 }}
        >
          <Link
            to={`/birds?country=${encodeURIComponent(pin.country)}`}
            className="bn-pin-link"
            title={`Birds from ${pin.country}`}
            aria-label={`Birds from ${pin.country}`}
          >
            <span className="bn-pin-ping" aria-hidden="true" />
            {pin.label ? (
              <BirdDisc bird={pin.bird} className="bn-pin-disc" />
            ) : (
              <i className="bn-pin-dot" />
            )}
            {pin.label && <span className="bn-pin-label">{pin.country}</span>}
          </Link>
        </motion.div>
      ))}
    </div>
  );
}

const BARS = [0.32, 0.72, 0.44, 0.86, 0.58, 1];

function PedigreeChart() {
  return (
    <WindowFrame className="bn-chart">
      <div className="bn-bars" aria-hidden="true">
        {BARS.map((h, i) => (
          <motion.i
            key={i}
            className={i === BARS.length - 1 ? 'is-accent' : ''}
            style={{ height: `${h * 100}%` }}
            initial={{ scaleY: 0 }}
            whileInView={{ scaleY: 1 }}
            viewport={VIEW}
            transition={{ duration: 0.9, ease: EASE, delay: 0.15 + i * 0.08 }}
          />
        ))}
      </div>
      <motion.span
        className="bn-cursor bn-cursor-a"
        animate={{ x: [0, 14, -6, 0], y: [0, -8, 6, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
      >
        <MousePointer2 size={15} /> <b>Sire line</b>
      </motion.span>
      <motion.span
        className="bn-cursor bn-cursor-b"
        animate={{ x: [0, -12, 8, 0], y: [0, 10, -4, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
      >
        <MousePointer2 size={15} /> <b>Dam line</b>
      </motion.span>
      <div className="bn-chart-bar">
        <span>Completeness · COI · shared ancestors</span>
        <em>Open tree</em>
      </div>
    </WindowFrame>
  );
}

const GENES = ['e', 'd', 'C', 'T', 'S', 'b', 'Bᴬ', 'G'];

function GeneOrbit() {
  // Children of a bordered ring are positioned inside its border, so the token
  // radius is half the inner box plus half the border width (the ring's centre line).
  const ring = (list: string[], border: number) =>
    list.map((g, i) => {
      const a = (i / list.length) * Math.PI * 2 - Math.PI / 2;
      const r = `(50% + ${border / 2}px)`;
      return (
        <span
          key={g}
          className="bn-gene"
          style={{
            left: `calc(50% + ${Math.cos(a).toFixed(4)} * ${r})`,
            top: `calc(50% + ${Math.sin(a).toFixed(4)} * ${r})`,
          }}
        >
          <b>{g}</b>
        </span>
      );
    });
  return (
    <div className="bn-orbit" aria-hidden="true">
      <div className="bn-ring bn-ring-outer">{ring(GENES.slice(0, 5), 30)}</div>
      <div className="bn-ring bn-ring-inner">{ring(GENES.slice(5), 26)}</div>
      <span className="bn-core">
        <BrandMark />
      </span>
    </div>
  );
}

function RecordWindow({ bird }: { bird?: BirdSummary }) {
  return (
    <WindowFrame className="bn-record">
      <div className="bn-record-panes">
        <div className="bn-record-card">
          {bird ? (
            <>
              <span className="bn-record-avatar">
                <BirdDisc bird={bird} />
                <i aria-hidden="true" />
              </span>
              <div>
                <small>Pigeon record</small>
                <strong>{bird.name}</strong>
                <span>{bird.ringNumber}</span>
              </div>
            </>
          ) : (
            <div className="skeleton" style={{ height: 64, width: '100%' }} />
          )}
          <ul>
            {['Characteristics', 'Parents', 'Race results', 'Sources'].map((label, i) => (
              <motion.li
                key={label}
                initial={{ opacity: 0, x: -10 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={VIEW}
                transition={{ duration: 0.5, ease: EASE, delay: 0.25 + i * 0.08 }}
              >
                {label}
              </motion.li>
            ))}
          </ul>
        </div>
        <div className="bn-record-side">
          <span className="bn-record-status">
            <ShieldCheck size={15} /> Verified record
          </span>
          {bird && (
            <Link to={`/birds/${bird.id}`} className="text-link card-inner-link">
              Open this record <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </div>
    </WindowFrame>
  );
}

export default function Bento({
  birds,
  featured,
}: {
  birds?: BirdSummary[];
  featured?: BirdSummary;
}) {
  const tiles = [
    {
      key: 'map',
      span: 'bn-wide',
      visual: <WorldMap birds={birds} />,
      title: 'Bloodlines from lofts worldwide',
      // No card link: "Reviewed before it’s published" already opens the directory,
      // and each pin opens it filtered to that country.
      to: undefined as string | undefined,
      text: 'Each pin marks a country with published birds on record, from Belgian classics to new lines.',
    },
    {
      key: 'chart',
      span: '',
      visual: <PedigreeChart />,
      title: 'Read a pedigree in seconds',
      to: featured ? `/birds/${featured.id}/pedigree` : '/birds',
      text: 'Completeness by generation, shared ancestors and inbreeding, summarised on every record.',
    },
    {
      key: 'orbit',
      span: '',
      visual: <GeneOrbit />,
      title: 'Genetics, explained',
      to: '/genetics',
      text: 'The guide explains the loci behind each colour and pattern, and how each is inherited.',
    },
    {
      key: 'record',
      span: 'bn-wide',
      visual: <RecordWindow bird={featured} />,
      title: 'One record, every detail',
      // The "Open this record" button inside the window is the way in.
      to: undefined,
      text: 'Characteristics, parents, race results and source documents live together on a single page.',
    },
  ];
  return (
    <section className="hx-section">
      <SectionTitle
        title="Everything about a bird, *connected*"
        lede="Every record links to its parents, its offspring and the genetics behind its colour."
      />
      <div className="bn-grid">
        {tiles.map((t, i) => (
          <HomeCard key={t.key} id={t.key} delay={(i % 2) * 0.1} className={`bn-tile ${t.span}`}>
            <div className="bn-visual">{t.visual}</div>
            <h3>
              {t.to ? (
                <CardLink id={t.key} to={t.to}>
                  {t.title}
                </CardLink>
              ) : (
                t.title
              )}
            </h3>
            <p>{t.text}</p>
          </HomeCard>
        ))}
      </div>
    </section>
  );
}

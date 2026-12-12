import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { get, type BirdSummary, type PedigreeNode, type PedigreeResponse } from '../lib/api';
import { useCountUp, useReducedMotion } from '../lib/motion';
import { BirdArtwork } from './BirdArtwork';

type Slot = { node?: PedigreeNode; label: string; hidden: boolean };
const sexClass = (sex?: string) => (sex === 'MALE' ? 'male' : sex === 'FEMALE' ? 'female' : '');

/** How long each featured bird stays on screen before the next one grows in. */
const DWELL_MS = 7000;

const pedigreeQuery = (id: string) => ({
  queryKey: ['pedigree', id, 3],
  queryFn: () => get<PedigreeResponse>(`/birds/${id}/pedigree?depth=3`),
});

function MiniCard({ slot, showRing = false }: { slot: Slot; showRing?: boolean }) {
  if (!slot.node)
    return (
      <div className="mp-card missing">
        <span>{slot.label}</span>
        <strong>{slot.hidden ? 'Private record' : 'Not recorded'}</strong>
      </div>
    );
  return (
    <Link to={`/birds/${slot.node.id}`} className={`mp-card ${sexClass(slot.node.sex)}`}>
      <span>{slot.label}</span>
      <strong title={slot.node.name}>{slot.node.name}</strong>
      {showRing && <small>{slot.node.ringNumber}</small>}
    </Link>
  );
}

function Tree({ data }: { data: PedigreeResponse }) {
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  const root = byId.get(data.rootId);
  const parentOf = (
    child: PedigreeNode | undefined,
    which: 'fatherId' | 'motherId',
    label: string,
  ): Slot => {
    const id = child?.[which];
    return { node: id ? byId.get(id) : undefined, label, hidden: !!id && !byId.has(id) };
  };
  const sire = parentOf(root, 'fatherId', 'Sire');
  const dam = parentOf(root, 'motherId', 'Dam');
  const grand = [
    parentOf(sire.node, 'fatherId', 'Grandsire'),
    parentOf(sire.node, 'motherId', 'Granddam'),
    parentOf(dam.node, 'fatherId', 'Grandsire'),
    parentOf(dam.node, 'motherId', 'Granddam'),
  ];
  const known = [sire, dam, ...grand].filter((s) => s.node).length;
  const counted = useCountUp(known, 900) ?? 0;
  if (!root) return null;

  return (
    <>
      {/* Keyed by bird so the whole tree grows in again for each new bird. */}
      <div className="mp mp-grow" key={root.id}>
        <div className="mp-root">
          <Link to={`/birds/${root.id}`} className={`mp-card ${sexClass(root.sex)}`}>
            <div className="mp-root-photo">
              <BirdArtwork bird={root} showLabel={false} />
            </div>
            <span>Selected bird</span>
            <strong title={root.name}>{root.name}</strong>
            <small>{root.ringNumber}</small>
          </Link>
        </div>
        <div className="mp-col mp-parents">
          <div className="mp-cell">
            <MiniCard slot={sire} showRing />
          </div>
          <div className="mp-cell">
            <MiniCard slot={dam} showRing />
          </div>
        </div>
        <div className="mp-col mp-grand">
          {[grand.slice(0, 2), grand.slice(2)].map((pair, i) => (
            <div className="mp-pair" key={i}>
              {pair.map((slot, j) => (
                <div className="mp-cell" key={j}>
                  <MiniCard slot={slot} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mini-pedigree-foot">
        <span>
          <strong className="tabular">{counted} of 6</strong> ancestors on record in the first two
          generations
        </span>
        <span className="mp-meter" aria-hidden="true">
          <span key={root.id} style={{ width: `${(known / 6) * 100}%` }} />
        </span>
      </div>
    </>
  );
}

/**
 * A live three-generation pedigree on the home page. It cycles through a few
 * published birds with recorded parents, growing each tree from the bird out
 * to its grandparents. Hovering or focusing it pauses the rotation.
 */
export default function FeaturedPedigree({ birds }: { birds?: BirdSummary[] }) {
  const reduced = useReducedMotion();
  const client = useQueryClient();
  const [index, setIndex] = useState(0);
  const count = birds?.length ?? 0;
  const current = birds?.[count ? index % count : 0];

  const { data } = useQuery({
    ...pedigreeQuery(current?.id ?? ''),
    enabled: !!current,
    // Keep the previous tree on screen until the next one has loaded.
    placeholderData: keepPreviousData,
  });

  // Fetch the next bird's pedigree early so the hand-over is seamless.
  const next = count > 1 ? birds![(index + 1) % count] : undefined;
  useEffect(() => {
    if (next) void client.prefetchQuery(pedigreeQuery(next.id));
  }, [client, next]);

  if (!current || !data)
    return <div className="mini-pedigree skeleton" style={{ minHeight: 420 }} aria-hidden="true" />;

  const shownId = data.rootId;
  const autoplay = count > 1 && !reduced;

  return (
    <section className="mini-pedigree" aria-label="Featured pedigree">
      <div className="mini-pedigree-head">
        <span className="eyebrow">Featured pedigree</span>
        <Link to={`/birds/${shownId}/pedigree`} className="text-link">
          Open full tree <ArrowRight size={14} />
        </Link>
      </div>
      <div aria-live="polite">
        <Tree data={data} />
      </div>
      {count > 1 && (
        <div className="mp-rotator">
          <div className="mp-dots" role="group" aria-label="Choose a featured bird">
            {birds!.map((b, i) => (
              <button
                key={b.id}
                type="button"
                className={i === index % count ? 'active' : ''}
                aria-label={`Show the pedigree of ${b.name}`}
                aria-pressed={i === index % count}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          {autoplay && (
            // The bar's CSS animation is the timer: it pauses on hover/focus,
            // and when it finishes the next bird is shown.
            <span className="mp-timer" aria-hidden="true">
              <span
                key={index}
                style={{ animationDuration: `${DWELL_MS}ms` }}
                onAnimationEnd={() => setIndex((i) => (i + 1) % count)}
              />
            </span>
          )}
        </div>
      )}
    </section>
  );
}

import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { get, type BirdSummary, type PedigreeNode, type PedigreeResponse } from '../lib/api';
import { BirdArtwork } from './BirdArtwork';

type Slot = { node?: PedigreeNode; label: string; hidden: boolean };
const sexClass = (sex?: string) => (sex === 'MALE' ? 'male' : sex === 'FEMALE' ? 'female' : '');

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

/** A live three-generation pedigree of one published bird. */
export default function FeaturedPedigree({ bird }: { bird?: BirdSummary }) {
  const { data } = useQuery({
    queryKey: ['pedigree', bird?.id, 3],
    queryFn: () => get<PedigreeResponse>(`/birds/${bird!.id}/pedigree?depth=3`),
    enabled: !!bird,
  });

  if (!bird || !data)
    return <div className="mini-pedigree skeleton" style={{ minHeight: 420 }} aria-hidden="true" />;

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

  return (
    <section className="mini-pedigree" aria-label={`Three-generation pedigree of ${bird.name}`}>
      <div className="mini-pedigree-head">
        <span className="eyebrow">Featured pedigree</span>
        <Link to={`/birds/${bird.id}/pedigree`} className="text-link">
          Open full tree <ArrowRight size={14} />
        </Link>
      </div>
      <div className="mp">
        <div className="mp-root">
          <Link to={`/birds/${bird.id}`} className={`mp-card ${sexClass(root?.sex)}`}>
            <div className="mp-root-photo">
              <BirdArtwork bird={root ?? bird} showLabel={false} />
            </div>
            <span>Selected bird</span>
            <strong title={bird.name}>{bird.name}</strong>
            <small>{bird.ringNumber}</small>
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
          <strong>{known} of 6</strong> ancestors on record in the first two generations
        </span>
      </div>
    </section>
  );
}

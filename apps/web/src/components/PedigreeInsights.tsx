import { Link } from 'react-router-dom';
import type { PedigreeResponse } from '../lib/api';
import { usePedigreeAnalysis } from '../lib/usePedigree';
import './PedigreeTree.css';

const GENERATION_NAMES = [
  'Parents',
  'Grandparents',
  'Great-grandparents',
  'Great-great-grandparents',
];

const percent = (value: number) =>
  value === 0 ? '0%' : value < 0.001 ? '<0.1%' : `${(value * 100).toFixed(value < 0.1 ? 2 : 1)}%`;

/** Inbreeding coefficient, shared ancestors and pedigree completeness for one bird. */
export default function PedigreeInsights({
  data,
  compact = false,
}: {
  data: PedigreeResponse;
  compact?: boolean;
}) {
  const analysis = usePedigreeAnalysis(data);
  if (!analysis) return null;
  const { coi, common, completeness, generationsLoaded } = analysis;

  return (
    <section
      className={`insights ${compact ? 'insights-compact' : ''}`}
      aria-label="Pedigree analysis"
    >
      <div className="insight">
        <span className="insight-label">Inbreeding coefficient (COI)</span>
        <strong className="insight-value">{percent(coi)}</strong>
        <span className="insight-note">
          Wright’s method, using up to {generationsLoaded} generations on record.{' '}
          {coi === 0
            ? 'No shared ancestors on record.'
            : 'Higher means more closely related parents.'}
        </span>
      </div>

      <div className="insight">
        <span className="insight-label">Shared ancestors</span>
        <strong className="insight-value">{common.length}</strong>
        {common.length ? (
          <span className="insight-note">
            {common.slice(0, 3).map((b, i) => (
              <span key={b.id}>
                {i > 0 && ', '}
                <Link to={`/birds/${b.id}`}>{b.name}</Link>
              </span>
            ))}
            {common.length > 3 && ` and ${common.length - 3} more`}
          </span>
        ) : (
          <span className="insight-note">Sire and dam have no ancestor in common on record.</span>
        )}
      </div>

      <div className="insight insight-wide">
        <span className="insight-label">
          Pedigree completeness · {Math.round(completeness.ratio * 100)}% over{' '}
          {completeness.byGeneration.length} generations
        </span>
        <ol className="completeness">
          {completeness.byGeneration.map((g, i) => (
            <li key={g.generation}>
              <span>{GENERATION_NAMES[i] ?? `Generation ${g.generation + 1}`}</span>
              <span className="completeness-bar" aria-hidden="true">
                <span style={{ width: `${(g.known / g.slots) * 100}%` }} />
              </span>
              <span className="completeness-count">
                {g.known}/{g.slots}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

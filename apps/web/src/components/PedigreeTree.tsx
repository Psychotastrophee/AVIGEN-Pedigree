import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownUp,
  ArrowLeftRight,
  ExternalLink,
  GitBranch,
  Maximize2,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { get, type BirdDetail } from '../lib/api';
import {
  layoutPedigree,
  relationLabel,
  type BirdSlot,
  type Direction,
  type MissingSlot,
} from '../lib/pedigreeLayout';
import { usePedigree } from '../lib/usePedigree';
import { useTheme } from '../lib/theme';
import { Loading, ErrorBlock } from './Common';
import { BirdArtwork } from './BirdArtwork';
import PedigreeInsights from './PedigreeInsights';
import './PedigreeTree.css';

const CARD = { width: 236, height: 88 };
const MISSING = { width: 236, height: 46 };
const GENERATION_CHOICES = [3, 4, 5] as const;
const FIT = { padding: 0.12, maxZoom: 1, minZoom: 0.45 };

type BirdData = {
  slot: BirdSlot;
  direction: Direction;
  repeated: boolean;
  open: (id: string) => void;
  toggle: (slot: BirdSlot) => void;
};
type MissingData = { slot: MissingSlot; direction: Direction };

const sexClass = (sex: string) =>
  sex === 'MALE' ? 'male' : sex === 'FEMALE' ? 'female' : 'unknown';
const sexLabel = (sex: string) => (sex === 'MALE' ? '♂' : sex === 'FEMALE' ? '♀' : '?');

const BirdCardNode = memo(function BirdCardNode({ data }: NodeProps) {
  const { slot, direction, repeated, open, toggle } = data as unknown as BirdData;
  const { bird } = slot;
  const lr = direction === 'LR';
  return (
    <div
      className={`pe-card pe-${sexClass(bird.sex)} ${slot.depth === 0 ? 'pe-root' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={`${relationLabel(slot.key)}: ${bird.name}. Open details.`}
      onClick={() => open(bird.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open(bird.id);
        }
      }}
    >
      {slot.depth > 0 && (
        <Handle type="target" position={lr ? Position.Left : Position.Top} isConnectable={false} />
      )}
      <div className="pe-photo">
        <BirdArtwork bird={bird} showLabel={false} />
      </div>
      <div className="pe-body">
        <span className="pe-relation">
          {relationLabel(slot.key)}
          {repeated && (
            <span
              className="pe-repeat"
              title="This ancestor appears more than once in the pedigree"
            >
              Repeated
            </span>
          )}
        </span>
        <strong className="pe-name" title={bird.name}>
          {bird.name}
        </strong>
        <span className="pe-meta">{bird.ringNumber}</span>
        <span className="pe-meta">
          <span className={`pe-sex pe-sex-${sexClass(bird.sex)}`}>{sexLabel(bird.sex)}</span>{' '}
          {bird.color || 'Colour not recorded'}
        </span>
      </div>
      {slot.expandable && (
        <button
          type="button"
          className={`pe-toggle nodrag nopan ${lr ? 'pe-toggle-lr' : 'pe-toggle-tb'}`}
          aria-expanded={slot.expanded}
          aria-label={`${slot.expanded ? 'Hide' : 'Show'} parents of ${bird.name}`}
          title={slot.expanded ? 'Hide parents' : 'Show parents'}
          onClick={(e) => {
            e.stopPropagation();
            toggle(slot);
          }}
        >
          {slot.expanded ? <Minus size={13} /> : <Plus size={13} />}
        </button>
      )}
      <Handle
        type="source"
        position={lr ? Position.Right : Position.Bottom}
        isConnectable={false}
      />
    </div>
  );
});

const MissingNode = memo(function MissingNode({ data }: NodeProps) {
  const { slot, direction } = data as unknown as MissingData;
  const parent = slot.side === 'sire' ? 'Sire' : 'Dam';
  return (
    <div className="pe-missing">
      <Handle
        type="target"
        position={direction === 'LR' ? Position.Left : Position.Top}
        isConnectable={false}
      />
      <span>{relationLabel(slot.key)}</span>
      <strong>{slot.reason === 'private' ? 'Private record' : `${parent} not recorded`}</strong>
    </div>
  );
});

const nodeTypes = { bird: BirdCardNode, missing: MissingNode };

export default function PedigreeTree({ id }: { id: string }) {
  const { data, error, isLoading } = usePedigree(id);
  const [direction, setDirection] = useState<Direction>('LR');
  const [generations, setGenerations] = useState<number>(3);
  // Manual expand/collapse per position; cleared when the generation count changes.
  const [overrides, setOverrides] = useState<Map<string, boolean>>(() => new Map());
  const [selected, setSelected] = useState<string | null>(null);
  const flow = useRef<ReactFlowInstance | null>(null);
  const { theme } = useTheme();

  const open = useCallback((birdId: string) => setSelected(birdId), []);
  const toggle = useCallback(
    (slot: BirdSlot) => setOverrides((old) => new Map(old).set(slot.key, !slot.expanded)),
    [],
  );

  const { nodes, edges, rootHasParents } = useMemo(() => {
    if (!data) return { nodes: [] as Node[], edges: [] as Edge[], rootHasParents: false };
    const repeated = new Set(data.repeatedIds);
    const layout = layoutPedigree(data, {
      direction,
      isExpanded: (key, depth) => overrides.get(key) ?? depth < generations - 1,
      bird: CARD,
      missing: MISSING,
      rankGap: 64,
      siblingGap: 14,
    });
    const nodes: Node[] = layout.slots.map((slot) => ({
      id: slot.key,
      type: slot.kind,
      position: { x: slot.x, y: slot.y },
      style: { width: slot.width, height: slot.height },
      draggable: false,
      selectable: false,
      focusable: false,
      data:
        slot.kind === 'bird'
          ? ({
              slot,
              direction,
              repeated: repeated.has(slot.bird.id),
              open,
              toggle,
            } satisfies BirdData)
          : ({ slot, direction } satisfies MissingData),
    }));
    const edges: Edge[] = layout.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      className: `pe-edge pe-edge-${e.side} ${e.missing ? 'pe-edge-missing' : ''}`,
      focusable: false,
    }));
    const root = layout.slots.find((s) => s.depth === 0);
    return { nodes, edges, rootHasParents: root?.kind === 'bird' && root.expandable };
  }, [data, direction, generations, overrides, open, toggle]);

  const { data: detail } = useQuery({
    queryKey: ['bird', selected],
    queryFn: () => get<BirdDetail>(`/birds/${selected}`),
    enabled: !!selected,
  });

  const fit = () => void flow.current?.fitView({ ...FIT, duration: 250 });

  if (isLoading) return <Loading label="Loading pedigree…" />;
  if (error) return <ErrorBlock error={error} />;
  if (!data) return null;

  return (
    <section className="pe-shell">
      <PedigreeInsights data={data} />

      <div className="pe-toolbar">
        <div className="pe-toolbar-group" role="group" aria-label="Generations shown">
          <span className="pe-toolbar-label">Generations</span>
          <div className="segmented">
            {GENERATION_CHOICES.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={generations === g}
                className={generations === g ? 'active' : ''}
                onClick={() => {
                  setGenerations(g);
                  setOverrides(new Map());
                }}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        <div className="pe-toolbar-group">
          <button
            type="button"
            className="button button-outline button-sm"
            onClick={() => setDirection((d) => (d === 'LR' ? 'TB' : 'LR'))}
          >
            {direction === 'LR' ? <ArrowDownUp size={15} /> : <ArrowLeftRight size={15} />}
            {direction === 'LR' ? 'Vertical layout' : 'Horizontal layout'}
          </button>
          <button type="button" className="button button-outline button-sm" onClick={fit}>
            <Maximize2 size={15} /> Fit to screen
          </button>
        </div>
      </div>

      <div className="pe-area">
        {rootHasParents ? (
          <ReactFlow
            key={`${direction}-${generations}`}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onInit={(instance) => (flow.current = instance)}
            fitView
            fitViewOptions={FIT}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            panOnDrag
            zoomOnScroll={false}
            panOnScroll={false}
            zoomOnPinch
            zoomOnDoubleClick={false}
            preventScrolling={false}
            minZoom={0.3}
            maxZoom={1.6}
            proOptions={{ hideAttribution: true }}
            colorMode={theme}
          >
            <Background gap={24} size={1} color={theme === 'dark' ? '#3a3833' : '#d9d4ca'} />
            <Controls showInteractive={false} position="bottom-right" />
          </ReactFlow>
        ) : (
          <div className="pe-empty">
            <GitBranch size={28} />
            <strong>No parents on record</strong>
            <span>This bird’s sire and dam have not been recorded yet.</span>
          </div>
        )}
      </div>
      <p className="pe-hint">
        Drag to pan · pinch or use the controls to zoom · select a bird for details · use{' '}
        <Plus size={12} aria-hidden="true" /> to show earlier generations of a branch.
      </p>

      {selected && (
        <div
          role="presentation"
          className="pe-overlay"
          onClick={() => setSelected(null)}
          onKeyDown={(e) => e.key === 'Escape' && setSelected(null)}
        >
          <aside
            className="pe-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Bird details"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pe-panel-head">
              <span className="eyebrow">Bird details</span>
              <button
                type="button"
                className="icon-button"
                aria-label="Close details"
                onClick={() => setSelected(null)}
                autoFocus
              >
                <X size={18} />
              </button>
            </div>
            {!detail || detail.id !== selected ? (
              <Loading label="Loading bird…" />
            ) : (
              <>
                <div className="pe-panel-photo">
                  <BirdArtwork bird={detail} />
                </div>
                <h2>{detail.name}</h2>
                <p className="pe-panel-ring">{detail.ringNumber}</p>
                <dl className="pe-facts">
                  {(
                    [
                      [
                        'Sex',
                        detail.sex === 'MALE' ? 'Male' : detail.sex === 'FEMALE' ? 'Female' : null,
                      ],
                      ['Colour', detail.color],
                      ['Pattern', detail.pattern],
                      ['Origin', [detail.region, detail.country].filter(Boolean).join(', ')],
                      ['Sire', detail.father?.name],
                      ['Dam', detail.mother?.name],
                    ] as const
                  ).map(([term, value]) => (
                    <div key={term}>
                      <dt>{term}</dt>
                      <dd>{value || 'Not recorded'}</dd>
                    </div>
                  ))}
                </dl>
                {detail.notes && <p className="pe-notes">{detail.notes}</p>}
                <div className="pe-links">
                  <Link className="button button-dark" to={`/birds/${detail.id}`}>
                    Open profile <ExternalLink size={14} />
                  </Link>
                  {detail.id !== id && (
                    <Link className="button button-outline" to={`/birds/${detail.id}/pedigree`}>
                      View its pedigree
                    </Link>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}

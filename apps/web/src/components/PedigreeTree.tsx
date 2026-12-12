import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Edge,
  type Node,
  type NodeMouseHandler,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowDownUp, ArrowLeftRight, GitBranch, Maximize2, Minus, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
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
  open: (id: string, newTab?: boolean) => void;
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
      title={`Open ${bird.name}’s profile`}
      aria-label={`${relationLabel(slot.key)}: ${bird.name}. Open profile.`}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open(bird.id, e.ctrlKey || e.metaKey);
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
  const flow = useRef<ReactFlowInstance | null>(null);
  // Set when a branch is opened or closed, so the view re-fits around the new tree.
  const refit = useRef(false);
  const { theme } = useTheme();
  const navigate = useNavigate();

  /** Opens a bird's profile; Ctrl/⌘ opens it in a new tab instead. */
  const open = useCallback(
    (birdId: string, newTab = false) => {
      const path = `/birds/${encodeURIComponent(birdId)}`;
      if (newTab) window.open(path, '_blank', 'noopener');
      else navigate(path);
    },
    [navigate],
  );
  const toggle = useCallback((slot: BirdSlot) => {
    refit.current = true;
    setOverrides((old) => new Map(old).set(slot.key, !slot.expanded));
  }, []);
  // React Flow only lets pointer events reach nodes that are clickable, so
  // clicks are handled here (the +/− buttons stop their own clicks).
  const onNodeClick = useCallback<NodeMouseHandler>(
    (event, node) => {
      if (node.type !== 'bird') return;
      open((node.data as unknown as BirdData).slot.bird.id, event.ctrlKey || event.metaKey);
    },
    [open],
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

  const fit = () => void flow.current?.fitView({ ...FIT, duration: 250 });

  // After a branch opens or closes, wait for React Flow to place the new
  // nodes, then bring the whole tree into view.
  useEffect(() => {
    if (!refit.current) return;
    refit.current = false;
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => void flow.current?.fitView({ ...FIT, duration: 350 })),
    );
    return () => cancelAnimationFrame(frame);
  }, [nodes]);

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
            onNodeClick={onNodeClick}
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
        Drag to pan · pinch or use the controls to zoom · click a bird to open its profile
        (Ctrl/⌘-click for a new tab) · use <Plus size={12} aria-hidden="true" /> to show earlier
        generations of a branch.
      </p>
    </section>
  );
}

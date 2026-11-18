import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Handle,
  MarkerType,
  Position,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from '@dagrejs/dagre';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownUp,
  ArrowLeftRight,
  ExternalLink,
  Info,
  Minus,
  Plus,
  RotateCcw,
  X,
  Maximize2,
  ChevronDown,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { get, type BirdDetail, type PedigreeNode, type PedigreeResponse } from '../lib/api';
import { Loading, ErrorBlock } from './Common';
import { BirdArtwork } from './BirdArtwork';
import './AvigenTreeStable.css';

/**
 * Compact pedigree v4: render just 3 generations initially (bird, parents,
 * grandparents). Every branch can be expanded individually to nine generations.
 * This avoids Dagre spreading the selected bird thousands of pixels away from
 * its parents and avoids `fitView` shrinking a 31-card chart into a thumbnail.
 */
const W = 288;
const H = 174;
const MORE_W = 92;
const MORE_H = 38;
const INITIAL_VISIBLE_GENERATIONS = 3;
const INITIAL_LOADED_GENERATIONS = 4;
const MAX_GENERATIONS = 9;
type Direction = 'LR' | 'TB';
type CardData = {
  bird: PedigreeNode;
  common: boolean;
  direction: Direction;
  open: (id: string) => void;
  collapse: (id: string) => void;
  expanded: boolean;
};
type MoreData = { direction: Direction; expand: () => void };

function BirdNode({ data }: NodeProps) {
  const { bird, common, direction, open, collapse, expanded } = data as unknown as CardData;
  const sex = bird.sex === 'MALE' ? 'male' : bird.sex === 'FEMALE' ? 'female' : 'unknown';
  return (
    <div className={`avc-card avc-${sex} ${bird.generation === 0 ? 'avc-selected' : ''}`}>
      <Handle
        type="target"
        position={direction === 'LR' ? Position.Left : Position.Top}
        isConnectable={false}
        className="avc-handle"
      />
      <div className="avc-head">
        <span>
          {bird.generation === 0
            ? 'SELECTED BIRD'
            : bird.generation === 1
              ? sex === 'male'
                ? 'SIRE · FATHER'
                : sex === 'female'
                  ? 'DAM · MOTHER'
                  : 'PARENT'
              : `GENERATION ${bird.generation + 1}`}
        </span>
        {common && <span className="avc-common">COMMON ANCESTOR</span>}
        {expanded && (
          <button
            type="button"
            title="Collapse this ancestral branch"
            aria-label={`Collapse ancestors of ${bird.name}`}
            className="avc-collapse nodrag nopan"
            onClick={(e) => {
              e.stopPropagation();
              collapse(bird.id);
            }}
          >
            <ChevronDown size={13} />
          </button>
        )}
      </div>
      <div className="avc-main">
        <div className="avc-photo">
          <BirdArtwork bird={bird} showLabel />
        </div>
        <div className="avc-info">
          <strong title={bird.name}>{bird.name}</strong>
          <span className="avc-ring">{bird.ringNumber}</span>
          <span className="avc-sex">
            {sex === 'male' ? '♂ Male' : sex === 'female' ? '♀ Female' : 'Sex unknown'}
          </span>
          <span className="avc-trait">{bird.color || 'Color not recorded'}</span>
          <span className="avc-trait">{bird.region || bird.country || 'Origin not recorded'}</span>
        </div>
      </div>
      <button
        type="button"
        className="avc-details nodrag nopan"
        onClick={(e) => {
          e.stopPropagation();
          open(bird.id);
        }}
      >
        <Info size={13} /> View bird details <ExternalLink size={13} />
      </button>
      <Handle
        type="source"
        position={direction === 'LR' ? Position.Right : Position.Bottom}
        isConnectable={false}
        className="avc-handle"
      />
    </div>
  );
}
function MoreNode({ data }: NodeProps) {
  const { direction, expand } = data as unknown as MoreData;
  return (
    <div className="avc-more">
      <Handle
        type="target"
        position={direction === 'LR' ? Position.Left : Position.Top}
        isConnectable={false}
        className="avc-handle"
      />
      <button
        type="button"
        className="nodrag nopan"
        onClick={(e) => {
          e.stopPropagation();
          expand();
        }}
      >
        <Plus size={14} /> Ancestors
      </button>
    </div>
  );
}
const types = { bird: BirdNode, more: MoreNode };

type GraphResult = { nodes: Node[]; edges: Edge[] };
function treeLayout(
  response: PedigreeResponse,
  direction: Direction,
  expanded: Set<string>,
  open: (id: string) => void,
  collapse: (id: string) => void,
  expand: (bird: PedigreeNode) => void,
): GraphResult {
  const byId = new Map(response.nodes.map((b) => [b.id, b]));
  const root = byId.get(response.rootId) || response.nodes.find((b) => b.generation === 0);
  if (!root) return { nodes: [], edges: [] };
  const queue = [root];
  const visible = new Map<string, PedigreeNode>();
  const more: Array<{ id: string; bird: PedigreeNode }> = [];
  const edges: Edge[] = [];
  while (queue.length) {
    const bird = queue.shift()!;
    if (visible.has(bird.id)) continue;
    visible.set(bird.id, bird);
    const parents = [bird.fatherId, bird.motherId].filter((id): id is string => !!id);
    const canReveal = parents.length > 0 || bird.hasHiddenAncestors;
    const expandedHere = bird.generation < INITIAL_VISIBLE_GENERATIONS - 1 || expanded.has(bird.id);
    if (!expandedHere && canReveal) {
      const moreId = `show-${bird.id}`;
      more.push({ id: moreId, bird });
      edges.push({
        id: `${bird.id}->${moreId}`,
        source: bird.id,
        target: moreId,
        type: 'smoothstep',
        style: { stroke: '#ff5722', strokeDasharray: '5 5', strokeWidth: 1.8 },
      });
    } else if (expandedHere) {
      for (const pid of parents) {
        const parent = byId.get(pid);
        if (!parent) continue;
        edges.push({
          id: `${bird.id}->${pid}`,
          source: bird.id,
          target: pid,
          type: 'smoothstep',
          style: { stroke: '#a59a8f', strokeWidth: 1.5 },
          markerEnd: { type: MarkerType.ArrowClosed, width: 8, height: 8, color: '#a59a8f' },
        });
        if (!visible.has(pid)) queue.push(parent);
      }
      // If a deeper branch is requested but not yet loaded, the API request
      // will fetch another generation. Do not mislabel missing data as known.
    }
  }
  const nodes: Node[] = [...visible.values()].map((bird) => ({
    id: bird.id,
    type: 'bird',
    position: { x: 0, y: 0 },
    draggable: false,
    selectable: false,
    style: { width: W, height: H },
    data: {
      bird,
      common: response.repeatedIds.includes(bird.id),
      direction,
      open,
      collapse,
      expanded: expanded.has(bird.id),
    },
  }));
  for (const item of more)
    nodes.push({
      id: item.id,
      type: 'more',
      position: { x: 0, y: 0 },
      draggable: false,
      selectable: false,
      style: { width: MORE_W, height: MORE_H },
      data: { direction, expand: () => expand(item.bird) },
    });
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: direction,
    nodesep: 16,
    ranksep: 56,
    marginx: 20,
    marginy: 18,
    ranker: 'network-simplex',
  });
  nodes.forEach((n) =>
    graph.setNode(n.id, {
      width: n.type === 'more' ? MORE_W : W,
      height: n.type === 'more' ? MORE_H : H,
    }),
  );
  edges.forEach((e) => graph.setEdge(e.source, e.target));
  dagre.layout(graph);
  return {
    nodes: nodes.map((n) => {
      const center = graph.node(n.id);
      const width = n.type === 'more' ? MORE_W : W;
      const height = n.type === 'more' ? MORE_H : H;
      return { ...n, position: { x: center.x - width / 2, y: center.y - height / 2 } };
    }),
    edges,
  };
}

export default function AvigenTreeStable({ id }: { id: string }) {
  const [loadedDepth, setLoadedDepth] = useState(INITIAL_LOADED_GENERATIONS);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [direction, setDirection] = useState<Direction>('LR');
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const flow = useRef<ReactFlowInstance | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const lastCentered = useRef('');
  const open = useCallback((id: string) => setSelected(id), []);
  const collapse = useCallback(
    (id: string) =>
      setExpanded((old) => {
        const next = new Set(old);
        next.delete(id);
        return next;
      }),
    [],
  );
  const expand = useCallback(
    (bird: PedigreeNode) => {
      setExpanded((old) => new Set(old).add(bird.id));
      if (bird.generation >= loadedDepth - 1)
        setLoadedDepth((d) => Math.min(MAX_GENERATIONS, Math.max(d, bird.generation + 2)));
    },
    [loadedDepth],
  );
  const { data, error, isLoading } = useQuery({
    queryKey: ['pedigree', id, loadedDepth],
    queryFn: () =>
      get<PedigreeResponse>(`/birds/${encodeURIComponent(id)}/pedigree?depth=${loadedDepth}`),
    enabled: !!id,
    placeholderData: (previous) => (previous?.rootId === id ? previous : undefined),
  });
  const { data: detail } = useQuery({
    queryKey: ['bird', selected],
    queryFn: () => get<BirdDetail>(`/birds/${selected}`),
    enabled: !!selected,
  });
  const { nodes, edges } = useMemo(
    () =>
      data
        ? treeLayout(data, direction, expanded, open, collapse, expand)
        : { nodes: [], edges: [] },
    [data, direction, expanded, open, collapse, expand],
  );
  useEffect(() => {
    setLoadedDepth(INITIAL_LOADED_GENERATIONS);
    setExpanded(new Set());
    setSelected(null);
    setDirection('LR');
    lastCentered.current = '';
  }, [id]);

  const centerVisible = useCallback(
    (animate = false) => {
      const instance = flow.current,
        area = host.current;
      if (!instance || !area || !nodes.length) return;
      const minX = Math.min(...nodes.map((n) => n.position.x));
      const minY = Math.min(...nodes.map((n) => n.position.y));
      const maxX = Math.max(...nodes.map((n) => n.position.x + (n.type === 'more' ? MORE_W : W)));
      const maxY = Math.max(...nodes.map((n) => n.position.y + (n.type === 'more' ? MORE_H : H)));
      const width = maxX - minX,
        height = maxY - minY;
      // Visible overview, never fit an entire hidden nine-generation tree.
      const scale = Math.min(1, (area.clientWidth - 42) / width, (area.clientHeight - 42) / height);
      const z = Math.max(0.45, scale);
      const x = (area.clientWidth - width * z) / 2 - minX * z;
      const y = (area.clientHeight - height * z) / 2 - minY * z;
      void instance.setViewport({ x, y, zoom: z }, { duration: animate ? 220 : 0 });
      setZoom(Math.round(z * 100));
    },
    [nodes],
  );
  // On first render (or orientation change) center the COMPACT visible tree;
  // expanding a branch preserves the user's current pan and zoom.
  useEffect(() => {
    if (!nodes.length || !data || data.rootId !== id) return;
    const key = `${id}-${direction}`;
    if (lastCentered.current === key) return;
    if (!flow.current) return;
    lastCentered.current = key;
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => centerVisible()));
    return () => cancelAnimationFrame(raf);
  }, [nodes, data, id, direction, centerVisible]);
  const changeZoom = (factor: number) => {
    const instance = flow.current;
    if (!instance) return;
    void instance.zoomTo(Math.min(1.5, Math.max(0.45, instance.getZoom() * factor)), {
      duration: 150,
    });
  };
  const toggleDirection = () => {
    flow.current = null;
    lastCentered.current = '';
    setDirection((d) => (d === 'LR' ? 'TB' : 'LR'));
  };
  const resetTree = () => {
    setExpanded(new Set());
    lastCentered.current = '';
    requestAnimationFrame(() => centerVisible());
  };

  return (
    <section className="avc-shell">
      <div className="avc-toolbar">
        <div>
          <strong>Pedigree family tree</strong>
          <small>
            Compact viewer v4 · 3 generations initially · expand any ancestor to see more
          </small>
        </div>
        <div className="avc-tools">
          <button
            className="button button-outline button-sm"
            type="button"
            onClick={toggleDirection}
          >
            {direction === 'LR' ? <ArrowDownUp size={15} /> : <ArrowLeftRight size={15} />}{' '}
            {direction === 'LR' ? 'Vertical' : 'Horizontal'}
          </button>
          <button className="button button-outline button-sm" type="button" onClick={resetTree}>
            <RotateCcw size={15} /> Reset branches
          </button>
          <button
            className="button button-outline button-sm"
            type="button"
            onClick={() => centerVisible(true)}
          >
            <Maximize2 size={15} /> Center visible
          </button>
        </div>
      </div>
      <p className="avc-help">
        The selected bird, parents and grandparents are shown first. Click a dotted{' '}
        <strong>+ Ancestors</strong> branch to reveal more generations, or click a bird card for its
        information.
      </p>
      <div className="avc-area" ref={host}>
        {isLoading && !data ? (
          <Loading label="Loading pedigree…" />
        ) : error ? (
          <ErrorBlock error={error} />
        ) : nodes.length ? (
          <>
            <ReactFlow
              key={`${id}-${direction}`}
              nodes={nodes}
              edges={edges}
              nodeTypes={types}
              fitView={false}
              defaultViewport={{ x: 0, y: 0, zoom: 1 }}
              onInit={(instance) => {
                flow.current = instance;
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    // Restore center in case onInit follows the data effect.
                    lastCentered.current = '';
                    centerVisible();
                    lastCentered.current = `${id}-${direction}`;
                  }),
                );
              }}
              onMoveEnd={(_, viewport) => setZoom(Math.round(viewport.zoom * 100))}
              onNodeClick={(_, node) => {
                if (node.type === 'bird') open(node.id);
              }}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable={false}
              panOnDrag
              zoomOnScroll={false}
              zoomOnPinch
              zoomOnDoubleClick={false}
              minZoom={0.45}
              maxZoom={1.5}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#e7dfd6" gap={24} size={1} />
            </ReactFlow>
            <div className="avc-zoom" aria-label="Pedigree zoom controls">
              <button type="button" title="Zoom out" onClick={() => changeZoom(1 / 1.16)}>
                <Minus size={18} />
              </button>
              <span>{zoom}%</span>
              <button type="button" title="Zoom in" onClick={() => changeZoom(1.16)}>
                <Plus size={18} />
              </button>
              <button
                type="button"
                title="Center visible ancestors"
                onClick={() => centerVisible(true)}
              >
                <Maximize2 size={16} />
              </button>
            </div>
          </>
        ) : (
          <div className="avc-empty">No family records are available for this bird.</div>
        )}
      </div>
      {selected && (
        <div role="presentation" className="avc-overlay" onClick={() => setSelected(null)}>
          <aside
            className="avc-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Bird details"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="avc-panel-head">
              <strong>BIRD DETAILS</strong>
              <button type="button" title="Close details" onClick={() => setSelected(null)}>
                <X size={20} />
              </button>
            </div>
            {!detail ? (
              <Loading label="Loading bird…" />
            ) : (
              <>
                <div className="avc-panel-photo">
                  <BirdArtwork bird={detail} showLabel />
                </div>
                <h2>{detail.name}</h2>
                <p className="avc-panel-ring">{detail.ringNumber}</p>
                <dl>
                  {[
                    ['Sex', detail.sex],
                    ['Color', detail.color],
                    ['Pattern', detail.pattern],
                    ['Origin', detail.region || detail.country],
                    ['Father', detail.father?.name],
                    ['Mother', detail.mother?.name],
                  ].map(([term, value]) => (
                    <div key={term}>
                      <dt>{term}</dt>
                      <dd>{value || 'Not recorded'}</dd>
                    </div>
                  ))}
                </dl>
                <p className="avc-notes">{detail.notes || 'No extra notes recorded.'}</p>
                <div className="avc-links">
                  <Link
                    className="button button-dark"
                    to={`/birds/${selected}`}
                    onClick={() => setSelected(null)}
                  >
                    Full bird article <ExternalLink size={14} />
                  </Link>
                  <Link
                    className="button button-outline"
                    to={`/birds/${selected}/pedigree`}
                    onClick={() => setSelected(null)}
                  >
                    View this bird's tree
                  </Link>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}

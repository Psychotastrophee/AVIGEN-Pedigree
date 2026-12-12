import type { PedigreeNode, PedigreeResponse } from '@avigen/shared';

/** Generations shown at most, counting the selected bird as generation 1. */
export const MAX_GENERATIONS = 9;

export type Direction = 'LR' | 'TB';
export type Side = 'root' | 'sire' | 'dam';

type Base = {
  /** Position in the tree: "r" root, "r.s" sire, "r.d.s" maternal grandsire… */
  key: string;
  /** 0 = selected bird, 1 = parents, 2 = grandparents… */
  depth: number;
  side: Side;
  /** Key of the descendant this slot is a parent of (absent for the root). */
  childKey?: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type BirdSlot = Base & {
  kind: 'bird';
  bird: PedigreeNode;
  /** The bird has recorded parents and the generation limit is not reached. */
  expandable: boolean;
  expanded: boolean;
};
export type MissingSlot = Base & {
  kind: 'missing';
  side: 'sire' | 'dam';
  /** not-recorded: no parent on file. private: on file but not visible to this viewer. */
  reason: 'not-recorded' | 'private';
};
export type Slot = BirdSlot | MissingSlot;
export type PedigreeEdge = {
  id: string;
  source: string;
  target: string;
  side: 'sire' | 'dam';
  missing: boolean;
};

export type LayoutOptions = {
  direction: Direction;
  /** Whether the bird in this slot should show its parents. */
  isExpanded: (key: string, depth: number) => boolean;
  bird: { width: number; height: number };
  missing: { width: number; height: number };
  /** Gap between generations, and between neighbouring cards of a generation. */
  rankGap: number;
  siblingGap: number;
};

type TreeSlot = Omit<BirdSlot, 'x' | 'y'> | Omit<MissingSlot, 'x' | 'y'>;
type Tree = { slot: TreeSlot; children: Tree[] };

export function layoutPedigree(response: PedigreeResponse, options: LayoutOptions) {
  const byId = new Map(response.nodes.map((n) => [n.id, n]));
  const root = byId.get(response.rootId);
  if (!root) return { slots: [] as Slot[], edges: [] as PedigreeEdge[], width: 0, height: 0 };

  const build = (
    bird: PedigreeNode,
    key: string,
    depth: number,
    side: Side,
    childKey?: string,
  ): Tree => {
    const expandable = !!(bird.fatherId || bird.motherId) && depth < MAX_GENERATIONS - 1;
    const expanded = expandable && options.isExpanded(key, depth);
    const children: Tree[] = [];
    if (expanded)
      for (const [parentId, parentSide] of [
        [bird.fatherId, 'sire'],
        [bird.motherId, 'dam'],
      ] as const) {
        const parentKey = `${key}.${parentSide === 'sire' ? 's' : 'd'}`;
        const parent = parentId ? byId.get(parentId) : undefined;
        if (parent) children.push(build(parent, parentKey, depth + 1, parentSide, key));
        else
          children.push({
            slot: {
              kind: 'missing',
              key: parentKey,
              depth: depth + 1,
              side: parentSide,
              childKey: key,
              reason: parentId ? 'private' : 'not-recorded',
              ...options.missing,
            },
            children: [],
          });
      }
    return {
      slot: {
        kind: 'bird',
        key,
        depth,
        side,
        childKey,
        bird,
        expandable,
        expanded,
        ...options.bird,
      },
      children,
    };
  };
  const tree = build(root, 'r', 0, 'root');

  // Tidy layout: leaves are stacked in sire-before-dam order along the
  // "breadth" axis; each bird is centred on its own parents.
  const lr = options.direction === 'LR';
  const breadthOf = (s: TreeSlot) => (lr ? s.height : s.width);
  const rankStep = (lr ? options.bird.width : options.bird.height) + options.rankGap;
  const breadth = new Map<string, number>();
  const place = (node: Tree, start: number): number => {
    const size = breadthOf(node.slot);
    if (!node.children.length) {
      breadth.set(node.slot.key, start);
      return start + size + options.siblingGap;
    }
    let cursor = start;
    for (const child of node.children) cursor = place(child, cursor);
    const first = node.children[0];
    const last = node.children[node.children.length - 1];
    const centre =
      (breadth.get(first.slot.key)! +
        breadthOf(first.slot) / 2 +
        breadth.get(last.slot.key)! +
        breadthOf(last.slot) / 2) /
      2;
    const at = Math.max(start, centre - size / 2);
    breadth.set(node.slot.key, at);
    return Math.max(cursor, at + size + options.siblingGap);
  };
  place(tree, 0);

  const slots: Slot[] = [];
  const edges: PedigreeEdge[] = [];
  const walk = (node: Tree) => {
    const b = breadth.get(node.slot.key)!;
    const r = node.slot.depth * rankStep;
    slots.push({ ...node.slot, x: lr ? r : b, y: lr ? b : r } as Slot);
    for (const child of node.children) {
      edges.push({
        id: `${node.slot.key}->${child.slot.key}`,
        source: node.slot.key,
        target: child.slot.key,
        side: child.slot.side === 'dam' ? 'dam' : 'sire',
        missing: child.slot.kind === 'missing',
      });
      walk(child);
    }
  };
  walk(tree);

  const width = Math.max(...slots.map((s) => s.x + s.width));
  const height = Math.max(...slots.map((s) => s.y + s.height));
  return { slots, edges, width, height };
}

/** "Sire", "Maternal granddam", "Great-grandsire", "3× great-granddam"… */
export function relationLabel(key: string): string {
  const path = key.split('.').slice(1);
  if (!path.length) return 'Selected bird';
  const parent = path[path.length - 1] === 's' ? 'sire' : 'dam';
  if (path.length === 1) return parent === 'sire' ? 'Sire' : 'Dam';
  if (path.length === 2) return `${path[0] === 's' ? 'Paternal' : 'Maternal'} grand${parent}`;
  const greats = path.length - 2;
  return greats === 1 ? `Great-grand${parent}` : `${greats}× great-grand${parent}`;
}

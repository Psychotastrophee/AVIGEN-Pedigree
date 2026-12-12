/**
 * Pure pedigree analysis helpers shared by the API and the web app.
 *
 * Only ancestors present in `nodes` are treated as known. A parent id that
 * points outside the loaded set (private record, or beyond the loaded depth)
 * counts as unknown, so every figure here is a lower bound for the loaded
 * number of generations — never an invented value.
 */
export type PedigreeLink = {
  id: string;
  fatherId?: string | null;
  motherId?: string | null;
};

type Graph = Map<string, PedigreeLink>;

const toGraph = (nodes: readonly PedigreeLink[]): Graph => new Map(nodes.map((n) => [n.id, n]));

function knownParents(graph: Graph, id: string): [string | null, string | null] {
  const node = graph.get(id);
  const father = node?.fatherId && graph.has(node.fatherId) ? node.fatherId : null;
  const mother = node?.motherId && graph.has(node.motherId) ? node.motherId : null;
  return [father, mother];
}

/**
 * Wright's coefficient of inbreeding for every loaded bird, computed with the
 * recursive kinship method: F(x) = φ(sire, dam), where
 *   φ(a, a) = (1 + F(a)) / 2
 *   φ(a, b) = (φ(sire(a), b) + φ(dam(a), b)) / 2, expanding the individual
 *            that is not an ancestor of the other.
 */
export function createKinship(nodes: readonly PedigreeLink[]) {
  const graph = toGraph(nodes);
  const ancestorMemo = new Map<string, Set<string>>();
  const kinMemo = new Map<string, number>();
  const inbreedingMemo = new Map<string, number>();

  function ancestors(id: string): Set<string> {
    const cached = ancestorMemo.get(id);
    if (cached) return cached;
    const result = new Set<string>();
    ancestorMemo.set(id, result); // guards against malformed cyclic data
    for (const parent of knownParents(graph, id))
      if (parent) {
        result.add(parent);
        for (const a of ancestors(parent)) result.add(a);
      }
    return result;
  }

  function kinship(a: string | null, b: string | null): number {
    if (!a || !b) return 0;
    if (a === b) return (1 + inbreeding(a)) / 2;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    const cached = kinMemo.get(key);
    if (cached !== undefined) return cached;
    kinMemo.set(key, 0); // cycle guard
    // Never expand an individual that is an ancestor of the other one.
    const [expand, keep] = ancestors(b).has(a) ? [b, a] : [a, b];
    const [father, mother] = knownParents(graph, expand);
    const value = (kinship(father, keep) + kinship(mother, keep)) / 2;
    kinMemo.set(key, value);
    return value;
  }

  function inbreeding(id: string): number {
    const cached = inbreedingMemo.get(id);
    if (cached !== undefined) return cached;
    inbreedingMemo.set(id, 0); // cycle guard
    const [father, mother] = knownParents(graph, id);
    const value = kinship(father, mother);
    inbreedingMemo.set(id, value);
    return value;
  }

  return { kinship, inbreeding, ancestors };
}

/** Coefficient of inbreeding (0–1) of `rootId` using only the loaded ancestors. */
export function inbreedingCoefficient(rootId: string, nodes: readonly PedigreeLink[]): number {
  return createKinship(nodes).inbreeding(rootId);
}

/**
 * Ids that occur in both the sire's and the dam's ancestry (including the
 * parents themselves). Empty when the bird cannot be inbred on loaded data.
 */
export function commonAncestors(rootId: string, nodes: readonly PedigreeLink[]): string[] {
  const graph = toGraph(nodes);
  const { ancestors } = createKinship(nodes);
  const [father, mother] = knownParents(graph, rootId);
  if (!father || !mother) return [];
  const paternal = new Set([father, ...ancestors(father)]);
  return [mother, ...ancestors(mother)].filter((id) => paternal.has(id));
}

export type GenerationCompleteness = { generation: number; known: number; slots: number };

/**
 * How many ancestor positions are known per generation (1 = parents,
 * 2 = grandparents, ...). A repeated ancestor fills every position it occupies.
 */
export function pedigreeCompleteness(
  rootId: string,
  nodes: readonly PedigreeLink[],
  generations: number,
): { byGeneration: GenerationCompleteness[]; known: number; slots: number; ratio: number } {
  const graph = toGraph(nodes);
  const byGeneration: GenerationCompleteness[] = [];
  let row: Array<string | null> = graph.has(rootId) ? [rootId] : [];
  for (let generation = 1; generation <= generations; generation++) {
    row = row.flatMap((id) => (id ? knownParents(graph, id) : [null, null]));
    byGeneration.push({
      generation,
      known: row.filter(Boolean).length,
      slots: 2 ** generation,
    });
  }
  const known = byGeneration.reduce((sum, g) => sum + g.known, 0);
  const slots = byGeneration.reduce((sum, g) => sum + g.slots, 0);
  return { byGeneration, known, slots, ratio: slots ? known / slots : 0 };
}

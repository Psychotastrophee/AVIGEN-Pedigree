import { describe, it, expect } from 'vitest';
import type { PedigreeNode, PedigreeResponse } from '@avigen/shared';
import {
  layoutPedigree,
  relationLabel,
  MAX_GENERATIONS,
  type LayoutOptions,
} from './pedigreeLayout';

const bird = (
  id: string,
  sex: 'MALE' | 'FEMALE',
  fatherId?: string,
  motherId?: string,
): PedigreeNode => ({
  id,
  name: id,
  ringNumber: id,
  sex,
  verificationStatus: 'VERIFIED',
  visibility: 'PUBLIC',
  generation: 0,
  fatherId: fatherId ?? null,
  motherId: motherId ?? null,
  hasHiddenAncestors: false,
});

const options = (over: Partial<LayoutOptions> = {}): LayoutOptions => ({
  direction: 'LR',
  isExpanded: () => true,
  bird: { width: 200, height: 100 },
  missing: { width: 200, height: 50 },
  rankGap: 40,
  siblingGap: 10,
  ...over,
});

// x: sire s (parents ss, sd), dam d (parents ds, dd)
const full: PedigreeResponse = {
  rootId: 'x',
  depth: 3,
  repeatedIds: [],
  nodes: [
    bird('x', 'MALE', 's', 'd'),
    bird('s', 'MALE', 'ss', 'sd'),
    bird('d', 'FEMALE', 'ds', 'dd'),
    bird('ss', 'MALE'),
    bird('sd', 'FEMALE'),
    bird('ds', 'MALE'),
    bird('dd', 'FEMALE'),
  ],
};

const find = (slots: ReturnType<typeof layoutPedigree>['slots'], key: string) => {
  const slot = slots.find((s) => s.key === key);
  if (!slot) throw new Error(`missing slot ${key}`);
  return slot;
};

describe('layoutPedigree', () => {
  it('always places the sire line above the dam line (LR)', () => {
    const { slots } = layoutPedigree(full, options());
    expect(find(slots, 'r.s').y).toBeLessThan(find(slots, 'r.d').y);
    expect(find(slots, 'r.s.s').y).toBeLessThan(find(slots, 'r.s.d').y);
    expect(find(slots, 'r.s.d').y).toBeLessThan(find(slots, 'r.d.s').y);
    expect(find(slots, 'r.d.s').y).toBeLessThan(find(slots, 'r.d.d').y);
  });

  it('centres each bird on its parents and places generations left to right', () => {
    const { slots } = layoutPedigree(full, options());
    const s = find(slots, 'r.s');
    const centre = (k: string) => find(slots, k).y + find(slots, k).height / 2;
    expect(centre('r.s')).toBeCloseTo((centre('r.s.s') + centre('r.s.d')) / 2);
    expect(centre('r')).toBeCloseTo((centre('r.s') + centre('r.d')) / 2);
    expect(find(slots, 'r').x).toBe(0);
    expect(s.x).toBe(240);
    expect(find(slots, 'r.s.s').x).toBe(480);
  });

  it('places the sire line left of the dam line when vertical (TB)', () => {
    const { slots } = layoutPedigree(full, options({ direction: 'TB' }));
    expect(find(slots, 'r.s').x).toBeLessThan(find(slots, 'r.d').x);
    expect(find(slots, 'r.s').y).toBeGreaterThan(find(slots, 'r').y);
  });

  it('never overlaps cards within a generation', () => {
    const { slots } = layoutPedigree(full, options());
    for (let depth = 0; depth < 3; depth++) {
      const row = slots.filter((s) => s.depth === depth).sort((a, b) => a.y - b.y);
      for (let i = 1; i < row.length; i++)
        expect(row[i].y).toBeGreaterThanOrEqual(row[i - 1].y + row[i - 1].height);
    }
  });

  it('shows an unknown or private parent as a placeholder', () => {
    const response: PedigreeResponse = {
      rootId: 'x',
      depth: 3,
      repeatedIds: [],
      nodes: [
        bird('x', 'MALE', 's', 'hidden'),
        bird('s', 'MALE', undefined, 'sd'),
        bird('sd', 'FEMALE'),
      ],
    };
    const { slots, edges } = layoutPedigree(response, options());
    const dam = find(slots, 'r.d');
    expect(dam.kind).toBe('missing');
    expect(dam.kind === 'missing' && dam.reason).toBe('private');
    const grandsire = find(slots, 'r.s.s');
    expect(grandsire.kind === 'missing' && grandsire.reason).toBe('not-recorded');
    expect(edges.find((e) => e.target === 'r.d')?.missing).toBe(true);
  });

  it('keeps a repeated ancestor in every position it occupies', () => {
    // Full siblings: both parents share the same sire and dam.
    const response: PedigreeResponse = {
      rootId: 'x',
      depth: 3,
      repeatedIds: ['g', 'h'],
      nodes: [
        bird('x', 'MALE', 's', 'd'),
        bird('s', 'MALE', 'g', 'h'),
        bird('d', 'FEMALE', 'g', 'h'),
        bird('g', 'MALE'),
        bird('h', 'FEMALE'),
      ],
    };
    const { slots } = layoutPedigree(response, options());
    const g = slots.filter((s) => s.kind === 'bird' && s.bird.id === 'g').map((s) => s.key);
    expect(g.sort()).toEqual(['r.d.s', 'r.s.s']);
  });

  it('only expands what isExpanded allows and stops at the generation limit', () => {
    const collapsed = layoutPedigree(full, options({ isExpanded: (_k, depth) => depth < 1 }));
    expect(collapsed.slots.map((s) => s.key).sort()).toEqual(['r', 'r.d', 'r.s']);
    const sire = find(collapsed.slots, 'r.s');
    expect(sire.kind === 'bird' && sire.expandable && !sire.expanded).toBe(true);

    // A chain longer than the limit is cut at MAX_GENERATIONS.
    const chain = Array.from({ length: 15 }, (_, i) =>
      bird(`b${i}`, 'MALE', i < 14 ? `b${i + 1}` : undefined),
    );
    const deep = layoutPedigree(
      { rootId: 'b0', depth: 9, repeatedIds: [], nodes: chain },
      options(),
    );
    const birds = deep.slots.filter((s) => s.kind === 'bird');
    expect(Math.max(...birds.map((s) => s.depth))).toBe(MAX_GENERATIONS - 1);
  });
});

describe('relationLabel', () => {
  it('names relationships from the path', () => {
    expect(relationLabel('r')).toBe('Selected bird');
    expect(relationLabel('r.s')).toBe('Sire');
    expect(relationLabel('r.d')).toBe('Dam');
    expect(relationLabel('r.s.d')).toBe('Paternal granddam');
    expect(relationLabel('r.d.s')).toBe('Maternal grandsire');
    expect(relationLabel('r.d.s.d')).toBe('Great-granddam');
    expect(relationLabel('r.s.s.s.s')).toBe('2× great-grandsire');
  });
});

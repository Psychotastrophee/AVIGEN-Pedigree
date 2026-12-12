import { describe, it, expect } from 'vitest';
import {
  commonAncestors,
  inbreedingCoefficient,
  pedigreeCompleteness,
  type PedigreeLink,
} from '@avigen/shared';

// Small helper: bird(id, father, mother)
const b = (id: string, fatherId?: string, motherId?: string): PedigreeLink => ({
  id,
  fatherId: fatherId ?? null,
  motherId: motherId ?? null,
});

describe('inbreeding coefficient (Wright, textbook values)', () => {
  it('is 0 for unrelated parents', () => {
    const nodes = [
      b('x', 's', 'd'),
      b('s', 'a', 'b'),
      b('d', 'c', 'e'),
      b('a'),
      b('b'),
      b('c'),
      b('e'),
    ];
    expect(inbreedingCoefficient('x', nodes)).toBe(0);
    expect(commonAncestors('x', nodes)).toEqual([]);
  });

  it('is 0 when a parent is unknown', () => {
    expect(inbreedingCoefficient('x', [b('x', 's'), b('s')])).toBe(0);
  });

  it('is 25% for a full-sibling mating', () => {
    const nodes = [b('x', 's', 'd'), b('s', 'g', 'h'), b('d', 'g', 'h'), b('g'), b('h')];
    expect(inbreedingCoefficient('x', nodes)).toBeCloseTo(0.25, 10);
    expect(commonAncestors('x', nodes).sort()).toEqual(['g', 'h']);
  });

  it('is 12.5% for a half-sibling mating', () => {
    const nodes = [
      b('x', 's', 'd'),
      b('s', 'g', 'm1'),
      b('d', 'g', 'm2'),
      b('g'),
      b('m1'),
      b('m2'),
    ];
    expect(inbreedingCoefficient('x', nodes)).toBeCloseTo(0.125, 10);
  });

  it('is 25% for a parent × offspring mating', () => {
    // Dam is a daughter of the sire.
    const nodes = [b('x', 's', 'd'), b('s'), b('d', 's', 'm'), b('m')];
    expect(inbreedingCoefficient('x', nodes)).toBeCloseTo(0.25, 10);
    expect(commonAncestors('x', nodes)).toEqual(['s']);
  });

  it('is 6.25% for a first-cousin mating', () => {
    const nodes = [
      b('x', 's', 'd'),
      b('s', 'p1', 'q1'),
      b('d', 'p2', 'q2'),
      b('p1', 'g', 'h'), // p1 and p2 are full siblings
      b('p2', 'g', 'h'),
      b('q1'),
      b('q2'),
      b('g'),
      b('h'),
    ];
    expect(inbreedingCoefficient('x', nodes)).toBeCloseTo(0.0625, 10);
  });

  it('accounts for an inbred common ancestor (F_A = 25%)', () => {
    // A is the product of a full-sib mating; x is from a half-sib mating through A.
    const nodes = [
      b('x', 's', 'd'),
      b('s', 'A', 'm1'),
      b('d', 'A', 'm2'),
      b('A', 'p', 'q'),
      b('p', 'g', 'h'),
      b('q', 'g', 'h'),
      b('m1'),
      b('m2'),
      b('g'),
      b('h'),
    ];
    // (1/2)^3 × (1 + 0.25) = 0.15625
    expect(inbreedingCoefficient('x', nodes)).toBeCloseTo(0.15625, 10);
  });

  it('treats parents outside the loaded set as unknown', () => {
    // Full siblings, but their parents were not loaded.
    const nodes = [b('x', 's', 'd'), b('s', 'g', 'h'), b('d', 'g', 'h')];
    expect(inbreedingCoefficient('x', nodes)).toBe(0);
  });
});

describe('pedigree completeness', () => {
  it('counts known ancestor slots per generation', () => {
    const nodes = [b('x', 's', 'd'), b('s', 'g'), b('d'), b('g')];
    const result = pedigreeCompleteness('x', nodes, 3);
    expect(result.byGeneration).toEqual([
      { generation: 1, known: 2, slots: 2 },
      { generation: 2, known: 1, slots: 4 },
      { generation: 3, known: 0, slots: 8 },
    ]);
    expect(result.known).toBe(3);
    expect(result.slots).toBe(14);
  });

  it('fills every position a repeated ancestor occupies', () => {
    const nodes = [b('x', 's', 'd'), b('s', 'g', 'h'), b('d', 'g', 'h'), b('g'), b('h')];
    expect(pedigreeCompleteness('x', nodes, 2).byGeneration[1]).toEqual({
      generation: 2,
      known: 4,
      slots: 4,
    });
  });
});

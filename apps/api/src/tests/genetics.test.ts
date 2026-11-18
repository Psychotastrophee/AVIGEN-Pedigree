import { describe, it, expect } from 'vitest';
import { simulate } from '../genetics/engine.js';
describe('verified single-locus inheritance', () => {
  it('produces Mendelian 1:2:1 recessive red ratios and totals 100%', () => {
    const res = simulate('recessive-red', 'E/e', 'E/e');
    expect(res.status).toBe('calculated');
    expect(res.outcomes.reduce((n, x) => n + x.probability, 0)).toBe(100);
    expect(
      res.outcomes.filter((x) => x.genotype === 'e/e').reduce((n, x) => n + x.probability, 0),
    ).toBe(25);
    expect(res.outcomes.filter((x) => x.carrier).reduce((n, x) => n + x.probability, 0)).toBe(50);
  });
  it('handles pigeons as ZZ males and ZW females', () => {
    const res = simulate('dilute', 'D/d', 'd/W');
    expect(res.status).toBe('calculated');
    expect(res.outcomes.reduce((n, x) => n + x.probability, 0)).toBe(100);
    expect(res.outcomes.find((x) => x.sex === 'FEMALE' && x.genotype === 'd/W')?.probability).toBe(
      25,
    );
    expect(res.outcomes.find((x) => x.sex === 'MALE' && x.genotype === 'd/d')?.probability).toBe(
      25,
    );
  });
  it('never fabricates probabilities when genotypes are unknown', () => {
    const res = simulate('recessive-red', 'unknown', 'E/e');
    expect(res.status).toBe('insufficient');
    expect(res.outcomes).toEqual([]);
  });
  it('does not pretend unsupported traits are modeled', () =>
    expect(simulate('racing-speed', 'AA', 'aa').status).toBe('insufficient'));
});

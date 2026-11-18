import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const path = fileURLToPath(
  new URL('../../../../data/sample-data/pedigree-transcriptions.json', import.meta.url),
);
type Bird = {
  key: string;
  ringNumber: string;
  page: number;
  sex: string;
  father?: string;
  mother?: string;
};
const records = (JSON.parse(readFileSync(path, 'utf8')) as { birds: Bird[] }).birds;
describe('source pedigree seed integrity', () => {
  const map = new Map(records.map((b) => [b.key, b]));
  it('includes multiple legible source pedigrees', () => {
    expect(map.has('bluehope')).toBe(true);
    expect(map.has('silver')).toBe(true);
    expect(records.length).toBeGreaterThan(40);
  });
  it('references known male sires and female dams', () => {
    for (const b of records) {
      expect(b.ringNumber.length).toBeGreaterThan(0);
      expect(b.page).toBeGreaterThanOrEqual(1);
      expect(b.page).toBeLessThanOrEqual(11);
      if (b.father) {
        expect(map.has(b.father)).toBe(true);
        expect(map.get(b.father)?.sex).toBe('MALE');
      }
      if (b.mother) {
        expect(map.has(b.mother)).toBe(true);
        expect(map.get(b.mother)?.sex).toBe('FEMALE');
      }
    }
  });
  it('cannot contain circular ancestry', () => {
    const visit = (id: string, stack: Set<string>) => {
      expect(stack.has(id)).toBe(false);
      const b = map.get(id);
      if (!b) return;
      const next = new Set(stack);
      next.add(id);
      if (b.father) visit(b.father, next);
      if (b.mother) visit(b.mother, next);
    };
    for (const b of records) visit(b.key, new Set());
  });
});

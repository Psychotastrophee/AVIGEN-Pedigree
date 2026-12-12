import { describe, expect, it } from 'vitest';
import { describePlumage } from './plumage';
import { SAMPLE_PHOTOS, sampleFor, samplePhotoFor } from './samplePhotos';

const pick = (color: string | null, seed = 'bird-1') =>
  samplePhotoFor(describePlumage(color, null), seed).file;

describe('sample photos', () => {
  it('match recorded colours', () => {
    expect(pick('Silver')).toBe('blue-grizzle.jpg');
    expect(pick('Zwart (black)')).toBe('black.jpg');
    expect(pick('Black')).toBe('black.jpg');
    expect(pick('Blue white flight')).toBe('dark-white-flight.jpg');
    // The dark checker with white flights is itself a pied checker.
    expect(pick('Checker Pied')).toMatch(/check|white-flight/);
    expect(pick('Blue Checkered')).toMatch(/blue-checker/);
    expect(pick('White')).toMatch(/^white-homer/);
  });

  it('give each bird a stable photo and never a white bird for an unknown colour', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const file = pick(null, `seed-${i}`);
      expect(file).toBe(pick(null, `seed-${i}`));
      expect(file).not.toMatch(/^white/);
      seen.add(file);
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it('step aside when a real photograph exists', () => {
    expect(sampleFor({ id: 'x', images: [{}] })).toBeNull();
    expect(sampleFor({ id: 'x', images: [] })).not.toBeNull();
  });

  it('credit every photo', () => {
    for (const p of SAMPLE_PHOTOS) {
      expect(p.author).toBeTruthy();
      expect(p.license).toMatch(/^CC/);
      expect(p.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
  });
});

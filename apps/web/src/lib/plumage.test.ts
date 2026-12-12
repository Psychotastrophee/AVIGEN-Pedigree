import { describe, it, expect } from 'vitest';
import { describePlumage } from './plumage';

const known = (color: string | null, pattern: string | null = null) => {
  const p = describePlumage(color, pattern);
  if (!p.known) throw new Error(`expected "${color}" to be recognised`);
  return p;
};

describe('describePlumage', () => {
  it('keeps unrecorded colour unknown instead of guessing', () => {
    expect(describePlumage(null, null).known).toBe(false);
    expect(describePlumage('', '  ').known).toBe(false);
    expect(describePlumage('Unknown', null).known).toBe(false);
    expect(describePlumage('Purple-ish', null)).toEqual({
      known: false,
      label: 'Recorded as “Purple-ish”',
    });
  });

  it('reads the colours present in the archive', () => {
    expect(known('Blue Checkered')).toMatchObject({
      base: 'blue',
      pattern: 'check',
      white: 'none',
    });
    expect(known('Checker Pied')).toMatchObject({ base: 'blue', pattern: 'check', white: 'pied' });
    expect(known('Silver')).toMatchObject({ base: 'blue', dilute: true, pattern: 'bar' });
    expect(known('Zwart (black)')).toMatchObject({ base: 'black', pattern: 'spread' });
    expect(known('Black', 'Wide')).toMatchObject({ base: 'black', pattern: 'spread' });
  });

  it('distinguishes the red series and dilutes', () => {
    expect(known('Red check')).toMatchObject({ base: 'ash-red', pattern: 'check' });
    expect(known('Mealy')).toMatchObject({ base: 'ash-red', pattern: 'bar' });
    expect(known('Recessive red')).toMatchObject({ base: 'recessive-red', pattern: 'spread' });
    expect(known('Yellow')).toMatchObject({ base: 'recessive-red', dilute: true });
    expect(known('Dun')).toMatchObject({ base: 'black', dilute: true });
    expect(known('Khaki')).toMatchObject({ base: 'brown', dilute: true });
  });

  it('recognises patterns, white markings and Dutch terms', () => {
    expect(known('Dark checker')).toMatchObject({ pattern: 't-check' });
    expect(known('Blue', 'Barless')).toMatchObject({ pattern: 'barless' });
    expect(known('Blue bar grizzle')).toMatchObject({ pattern: 'bar', white: 'grizzle' });
    expect(known('Blauw gekrast')).toMatchObject({ base: 'blue', pattern: 'check' });
    expect(known('Schimmel')).toMatchObject({ white: 'grizzle' });
  });

  it('does not mistake a white bird for a pied one', () => {
    expect(known('White')).toMatchObject({ base: 'white', white: 'none' });
    expect(known('Blue white flight')).toMatchObject({ base: 'blue', white: 'pied' });
  });
});

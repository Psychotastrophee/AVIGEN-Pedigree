/**
 * Turns the free-text colour/pattern recorded for a pigeon into a structured
 * description used to draw its portrait. Recognises common English terms and
 * the Dutch/Flemish words often found on racing-pigeon pedigrees.
 *
 * Unrecorded colour stays "unknown": we never invent plumage for a bird.
 */
export type BaseColor = 'blue' | 'ash-red' | 'brown' | 'recessive-red' | 'black' | 'white';
export type WingPattern = 'barless' | 'bar' | 'check' | 't-check' | 'spread';
export type WhiteMarking = 'none' | 'pied' | 'grizzle';

export type Plumage =
  | { known: false; label: string }
  | {
      known: true;
      base: BaseColor;
      pattern: WingPattern;
      dilute: boolean;
      white: WhiteMarking;
      label: string;
    };

const UNKNOWN = /^(unknown|unverified|unspecified|not recorded|none|n\/?a|-|\?)$/;

const has = (text: string, re: RegExp) => re.test(text);

export function describePlumage(color?: string | null, pattern?: string | null): Plumage {
  const raw = [color, pattern]
    .map((s) => (s ?? '').trim())
    .filter((s) => s && !UNKNOWN.test(s.toLowerCase()))
    .join(' ');
  const text = raw.toLowerCase();
  if (!text) return { known: false, label: 'Colour not recorded' };

  const dilute = has(text, /silver|dilute|\bdun\b|khaki|yellow|cream|zilver|geel/);

  let base: BaseColor | null = null;
  if (has(text, /recessive red|rec\.? ?red|yellow|geel/)) base = 'recessive-red';
  else if (has(text, /ash.?red|mealy|\bred\b|vaal|\brood/)) base = 'ash-red';
  else if (has(text, /brown|chocolate|khaki|bruin/)) base = 'brown';
  else if (has(text, /\bwhite\b|\bwit\b/) && !has(text, /pied|flight|splash|\bbont/))
    base = 'white';
  else if (has(text, /black|zwart|spread|\bdun\b/)) base = 'black';
  else if (has(text, /blue|blauw|grey|gray|slate|silver|zilver/)) base = 'blue';

  let wing: WingPattern | null = null;
  if (base === 'black') wing = 'spread';
  else if (has(text, /t-?check|t-?pattern|dark check|velvet|donker/)) wing = 't-check';
  else if (has(text, /check|chequer|gekrast|geschelpt|krassen/)) wing = 'check';
  else if (has(text, /barless|zonder band/)) wing = 'barless';
  else if (has(text, /\bbars?\b|\bband/)) wing = 'bar';
  else if (has(text, /\bdark\b/)) wing = 't-check';

  const white: WhiteMarking = has(text, /grizzle|schimmel|sprenkel|fleck|mottle|stipple/)
    ? 'grizzle'
    : has(text, /pied|splash|\bbont|white flight|witpen|white head|\bwit\b/)
      ? 'pied'
      : 'none';

  // Nothing we recognise: keep the bird honest rather than guessing.
  if (!base && !wing && white === 'none') return { known: false, label: `Recorded as “${raw}”` };

  return {
    known: true,
    base: base ?? 'blue', // wild-type base when only a pattern is recorded
    pattern: wing ?? (base === 'recessive-red' || base === 'white' ? 'spread' : 'bar'),
    dilute,
    white,
    label: raw,
  };
}

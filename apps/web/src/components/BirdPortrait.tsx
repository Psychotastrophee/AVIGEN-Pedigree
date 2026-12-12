import { useId, useMemo } from 'react';
import type { Plumage } from '../lib/plumage';

type Palette = {
  body: string;
  shield: string;
  head: string;
  flights: string;
  mark: string;
  beak: string;
  sheen: [string, string] | null;
};

const UNKNOWN: Palette = {
  body: '#d4d6d9',
  shield: '#e0e2e4',
  head: '#c6c9cd',
  flights: '#b8bcc1',
  mark: '#b8bcc1',
  beak: '#a9adb2',
  sheen: null,
};

// [normal, dilute] palettes per base colour.
const PALETTES: Record<string, [Palette, Palette]> = {
  blue: [
    {
      body: '#8c96a2',
      shield: '#a9b1ba',
      head: '#6c7581',
      flights: '#4a515b',
      mark: '#23272d',
      beak: '#34373c',
      sheen: ['#3f9a78', '#7b4f96'],
    },
    {
      body: '#c3bfb5',
      shield: '#d4d0c7',
      head: '#aaa599',
      flights: '#8f877a',
      mark: '#7a6a5c',
      beak: '#8a8178',
      sheen: ['#a9b99c', '#b8a2b5'],
    },
  ],
  'ash-red': [
    {
      body: '#c6a698',
      shield: '#ddc8bd',
      head: '#b48979',
      flights: '#e4d9cf',
      mark: '#9a3d2b',
      beak: '#d8bead',
      sheen: ['#b98ab0', '#c47b78'],
    },
    {
      body: '#e0d2c2',
      shield: '#ebe1d4',
      head: '#d4bfab',
      flights: '#efe7de',
      mark: '#c79868',
      beak: '#e2cfc1',
      sheen: null,
    },
  ],
  brown: [
    {
      body: '#896a57',
      shield: '#a1846f',
      head: '#755744',
      flights: '#5d4434',
      mark: '#3e291e',
      beak: '#b39987',
      sheen: ['#7a8b5a', '#7c5a6e'],
    },
    {
      body: '#b8a587',
      shield: '#c8b79b',
      head: '#a5916e',
      flights: '#8e7b5d',
      mark: '#6d5c42',
      beak: '#c7b7a1',
      sheen: null,
    },
  ],
  'recessive-red': [
    {
      body: '#9d3a27',
      shield: '#a8442f',
      head: '#8c3221',
      flights: '#ad4a33',
      mark: '#88301f',
      beak: '#d7b8a4',
      sheen: ['#6d4a8a', '#4c7f6a'],
    },
    {
      body: '#d8b06a',
      shield: '#dfbc7a',
      head: '#cda15a',
      flights: '#e2c386',
      mark: '#c7984c',
      beak: '#e6cfb4',
      sheen: null,
    },
  ],
  black: [
    {
      body: '#2f3237',
      shield: '#353940',
      head: '#25282c',
      flights: '#1f2125',
      mark: '#1a1c1f',
      beak: '#2a2b2e',
      sheen: ['#2f9d78', '#7f4aa0'],
    },
    {
      body: '#6d6158',
      shield: '#776a60',
      head: '#61554d',
      flights: '#54483e',
      mark: '#493e36',
      beak: '#6a625c',
      sheen: null,
    },
  ],
  white: [
    {
      body: '#f2efe9',
      shield: '#f7f5f0',
      head: '#eeeae2',
      flights: '#ebe7de',
      mark: '#e2dcd1',
      beak: '#e1ccba',
      sheen: null,
    },
    {
      body: '#f2efe9',
      shield: '#f7f5f0',
      head: '#eeeae2',
      flights: '#ebe7de',
      mark: '#e2dcd1',
      beak: '#e1ccba',
      sheen: null,
    },
  ],
};

/** Deterministic PRNG so a bird's white markings are identical on every render. */
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

// Silhouette geometry in a 240 × 180 viewBox, bird facing right.
const BODY =
  'M168 60C150 63 138 74 126 80C100 88 70 99 32 117L27 128C58 131 90 132 112 136C140 142 172 138 188 121C200 105 199 84 191 70C186 62 178 58 168 60Z';
const TAIL = 'M72 105L22 117L19 130L28 133L78 128Z';
const SHIELD =
  'M162 80C142 74 114 81 94 95C80 105 62 115 44 123L70 126C100 124 130 120 150 111C165 103 170 89 162 80Z';
const FLIGHTS = 'M106 102C88 110 64 119 44 123L70 126C92 123 108 117 120 111Z';
const NECK = 'M165 61C161 71 163 81 171 87C179 91 189 88 194 80C193 72 189 65 184 61Z';
// Two bars across the rear of the wing shield, just in front of the flights.
const BARS = ['M128 87C128 97 126 107 123 116', 'M139 85C139 95 137 104 134 113'];

export function BirdPortrait({
  plumage,
  seed,
  title,
}: {
  plumage: Plumage;
  seed: string;
  title: string;
}) {
  const uid = useId().replace(/:/g, '');
  const id = (name: string) => `${uid}-${name}`;
  const palette = plumage.known
    ? PALETTES[plumage.base][plumage.dilute && plumage.base !== 'white' ? 1 : 0]
    : UNKNOWN;
  const pattern = plumage.known ? plumage.pattern : 'barless';
  const white = plumage.known ? plumage.white : 'none';
  const showBars = pattern === 'bar' || pattern === 'check' || pattern === 't-check';
  const showChecks = pattern === 'check' || pattern === 't-check';
  const tailBand = plumage.known && plumage.base !== 'white';

  const markings = useMemo((): Array<{
    x: number;
    y: number;
    r: number;
    rx: number;
    ry: number;
  }> => {
    const rand = seeded(seed);
    if (white === 'grizzle')
      return Array.from({ length: 70 }, () => ({
        x: 40 + rand() * 155,
        y: 58 + rand() * 80,
        r: 0.9 + rand() * 1.6,
        rx: 0,
        ry: 0,
      }));
    if (white === 'pied') {
      // A splash on the crown, then white on the belly/vent (typical pied markings).
      const patches = [
        { x: 170 + rand() * 6, y: 37 + rand() * 5, rx: 7 + rand() * 4, ry: 6 + rand() * 3 },
      ];
      const extra = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < extra; i++)
        patches.push({
          x: 150 + rand() * 28,
          y: 122 + rand() * 10,
          rx: 9 + rand() * 9,
          ry: 6 + rand() * 5,
        });
      return patches.map((p) => ({ ...p, r: 0 }));
    }
    return [];
  }, [seed, white]);

  return (
    <svg
      className="bird-portrait"
      viewBox="0 0 240 180"
      role="img"
      aria-label={title}
      preserveAspectRatio="xMidYMid slice"
    >
      <title>{title}</title>
      <defs>
        <radialGradient id={id('bg')} cx="62%" cy="38%" r="80%">
          <stop offset="0" stopColor="#fbfaf7" />
          <stop offset="1" stopColor="#e9e5dc" />
        </radialGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.12" />
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.16" />
        </linearGradient>
        {palette.sheen && (
          <linearGradient id={id('sheen')} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor={palette.sheen[0]} stopOpacity="0" />
            <stop offset="0.3" stopColor={palette.sheen[0]} stopOpacity="0.9" />
            <stop offset="0.7" stopColor={palette.sheen[1]} stopOpacity="0.8" />
            <stop offset="1" stopColor={palette.sheen[1]} stopOpacity="0" />
          </linearGradient>
        )}
        <clipPath id={id('body')}>
          <path d={BODY} />
        </clipPath>
        <clipPath id={id('shield')}>
          <path d={SHIELD} />
        </clipPath>
        <clipPath id={id('tail')}>
          <path d={TAIL} />
        </clipPath>
        <clipPath id={id('head')}>
          <circle cx="180" cy="50" r="16" />
        </clipPath>
        <pattern
          id={id('check')}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-18)"
        >
          <path d="M1 2L4 5.5L7 2V4.4L4 7.8L1 4.4Z" fill={palette.mark} />
        </pattern>
      </defs>

      <rect width="240" height="180" fill={`url(#${id('bg')})`} />
      <ellipse cx="146" cy="160" rx="50" ry="5.5" fill="#000" opacity="0.08" />

      {/* Legs sit behind the body */}
      <g stroke="#cf6f68" strokeLinecap="round" fill="none">
        <path d="M150 134L149 156M161 133L163 156" strokeWidth="3.2" />
        <path d="M141 157L149 156L156 158M156 157L163 156L170 158" strokeWidth="2.3" />
      </g>

      {/* Tail with terminal band */}
      <path d={TAIL} fill={palette.flights} />
      {tailBand && (
        <path
          d="M31 115L27 132"
          stroke={palette.mark}
          strokeWidth="7"
          clipPath={`url(#${id('tail')})`}
        />
      )}

      {/* Body */}
      <path d={BODY} fill={palette.body} />
      {palette.sheen && (
        <path
          d={NECK}
          fill={`url(#${id('sheen')})`}
          opacity="0.5"
          clipPath={`url(#${id('body')})`}
        />
      )}

      {/* Wing shield, pattern and flights */}
      <path d={SHIELD} fill={palette.shield} />
      <g clipPath={`url(#${id('shield')})`}>
        {pattern === 't-check' && <path d={SHIELD} fill={palette.mark} opacity="0.5" />}
        {showChecks && (
          <path
            d={SHIELD}
            fill={`url(#${id('check')})`}
            opacity={pattern === 't-check' ? 0.95 : 0.75}
          />
        )}
        {showBars &&
          BARS.map((d) => (
            <path
              key={d}
              d={d}
              stroke={palette.mark}
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
            />
          ))}
      </g>
      <path d={FLIGHTS} fill={palette.flights} />

      {/* White markings */}
      {white === 'grizzle' && (
        <g fill="#fbfaf6" opacity="0.85" clipPath={`url(#${id('body')})`}>
          {markings.map((m, i) => (
            <circle key={i} cx={m.x} cy={m.y} r={m.r} />
          ))}
        </g>
      )}
      {white === 'pied' && (
        <g fill="#fbfaf6">
          <g clipPath={`url(#${id('body')})`}>
            {markings.slice(1).map((m, i) => (
              <ellipse key={i} cx={m.x} cy={m.y} rx={m.rx} ry={m.ry} />
            ))}
          </g>
          <path d={FLIGHTS} opacity="0.92" />
        </g>
      )}

      <path d={BODY} fill={`url(#${id('shade')})`} />
      <path d={BODY} fill="none" stroke="#000" strokeOpacity="0.16" />

      {/* Head */}
      <circle cx="180" cy="50" r="16" fill={palette.head} stroke="#000" strokeOpacity="0.16" />
      {white === 'pied' && markings[0] && (
        <ellipse
          cx={markings[0].x}
          cy={markings[0].y}
          rx={markings[0].rx}
          ry={markings[0].ry}
          fill="#fbfaf6"
          clipPath={`url(#${id('head')})`}
        />
      )}
      <path d="M192 44C195 42 199 43 199 46C197 47.5 194 47.5 192 46Z" fill="#f1ede6" />
      <path d="M196 47L208 52.5L196 53.2Z" fill={palette.beak} />
      <circle cx="186" cy="46" r="5" fill="#ece6db" />
      <circle cx="186" cy="46" r="3.8" fill="#e5772b" />
      <circle cx="186" cy="46" r="1.7" fill="#111" />
      <circle cx="187.2" cy="44.9" r="0.75" fill="#fff" />
    </svg>
  );
}

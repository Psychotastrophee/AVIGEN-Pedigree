import {
  describePlumage,
  type BaseColor,
  type Plumage,
  type WhiteMarking,
  type WingPattern,
} from './plumage';

/**
 * Freely licensed pigeon photos from Wikimedia Commons, shown for birds that have no
 * uploaded photograph. They never show the bird itself, so every place that renders
 * one labels it "Sample photo". Each was cropped to 4:3 and resized for the web.
 */
export type SamplePhoto = {
  file: string;
  /** What the photo shows, e.g. "blue checker racing hen". */
  subject: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
  base: BaseColor;
  pattern: WingPattern;
  white: WhiteMarking;
  dilute?: boolean;
  /** Excluded from the pool used for birds whose colour was never recorded. */
  colourOnly?: boolean;
};

const BY_SA_4 = 'https://creativecommons.org/licenses/by-sa/4.0/';
const BY_SA_3 = 'https://creativecommons.org/licenses/by-sa/3.0/';
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

export const SAMPLE_PHOTOS: SamplePhoto[] = [
  {
    file: 'blue-checker-hen.jpg',
    subject: 'blue checker racing hen',
    author: 'Spookymomma',
    license: 'CC BY-SA 4.0',
    licenseUrl: BY_SA_4,
    source: commons('Racing_pigeon_hen,_side_view.jpg'),
    base: 'blue',
    pattern: 'check',
    white: 'none',
  },
  {
    file: 'mealy-homer.jpg',
    subject: 'mealy homing pigeon',
    author: 'Sundaramoorthy K',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: commons('Homing_Pigeon.jpg'),
    base: 'ash-red',
    pattern: 'bar',
    white: 'none',
  },
  {
    file: 'red-check-pied.jpg',
    subject: 'red check pied homing pigeon',
    author: 'Mat Fascione',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    source: commons('Homing_pigeon_on_a_landing_stage_-_geograph.org.uk_-_3749720.jpg'),
    base: 'ash-red',
    pattern: 'check',
    white: 'pied',
  },
  {
    file: 'blue-bar.jpg',
    subject: 'blue bar pigeon',
    author: 'Drcbrothephotographer',
    license: 'CC0',
    licenseUrl: CC0,
    source: commons('Street_pigeon,_Gyeonggido,_Guri_(1).jpg'),
    base: 'blue',
    pattern: 'bar',
    white: 'none',
  },
  {
    file: 'blue-bar-2.jpg',
    subject: 'blue bar pigeon',
    author: 'Drcbrothephotographer',
    license: 'CC0',
    licenseUrl: CC0,
    source: commons('A_Blue_bar_pigeon_in_South_Korea.jpg'),
    base: 'blue',
    pattern: 'bar',
    white: 'none',
  },
  {
    file: 'blue-checker.jpg',
    subject: 'blue checker pigeon',
    author: 'Rivugayen',
    license: 'CC BY-SA 4.0',
    licenseUrl: BY_SA_4,
    source: commons('Domestic_Pigeon_SaptarshiGayen.jpg'),
    base: 'blue',
    pattern: 'check',
    white: 'none',
  },
  {
    file: 'blue-checker-2.jpg',
    subject: 'blue checker pigeon',
    author: 'Trachemys',
    license: 'CC BY-SA 3.0',
    licenseUrl: BY_SA_3,
    source: commons('Domestic_Pigeon_(Columba_livia_f._domestica).jpg'),
    base: 'blue',
    pattern: 'check',
    white: 'none',
  },
  {
    file: 'black.jpg',
    subject: 'black pigeon',
    author: 'NutzerAusBerlin',
    license: 'CC0',
    licenseUrl: CC0,
    source: commons('Hamburg_20260815_Stadttauben_am_Bahnhof_Altona_01.jpg'),
    base: 'black',
    pattern: 'spread',
    white: 'none',
  },
  {
    file: 'dark-white-flight.jpg',
    subject: 'dark checker hen with white flights',
    author: 'Chrisy robo',
    license: 'CC BY-SA 3.0',
    licenseUrl: BY_SA_3,
    source: commons('Young_dark_checker_hen-_2014-02-08_16-50.jpg'),
    base: 'blue',
    pattern: 't-check',
    white: 'pied',
  },
  {
    file: 'blue-grizzle.jpg',
    subject: 'light grizzle homer',
    author: 'Bodlina',
    license: 'CC BY-SA 3.0',
    licenseUrl: BY_SA_3,
    source: commons('Giant_homer_grizzly.jpg'),
    base: 'blue',
    pattern: 'bar',
    white: 'grizzle',
    dilute: true,
  },
  {
    file: 'white-homer.jpg',
    subject: 'white racing homer',
    author: 'Bodlina',
    license: 'CC BY-SA 3.0',
    licenseUrl: BY_SA_3,
    source: commons('Racing_Homer_White.jpg'),
    base: 'white',
    pattern: 'barless',
    white: 'none',
    colourOnly: true,
  },
  {
    file: 'white-homer-2.jpg',
    subject: 'white racing homer',
    author: 'Bodlina',
    license: 'CC BY-SA 3.0',
    licenseUrl: BY_SA_3,
    source: commons('Racing_Homer_White_2.jpg'),
    base: 'white',
    pattern: 'barless',
    white: 'none',
    colourOnly: true,
  },
];

export const samplePhotoUrl = (photo: SamplePhoto) => `/sample-photos/${photo.file}`;

export const sampleCredit = (photo: SamplePhoto) =>
  `Photo: ${photo.author}, ${photo.license}, via Wikimedia Commons (cropped)`;

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The closest sample for a bird's recorded colour. Ties, and birds with no recorded
 * colour, are spread over the photos by a hash of the bird's id, so the same bird
 * always shows the same photo.
 */
export function samplePhotoFor(plumage: Plumage, seed: string): SamplePhoto {
  const h = hash(seed);
  if (!plumage.known) {
    const pool = SAMPLE_PHOTOS.filter((p) => !p.colourOnly);
    return pool[h % pool.length];
  }
  const score = (p: SamplePhoto) =>
    (p.base === plumage.base ? 4 : 0) +
    (p.pattern === plumage.pattern ? 2 : 0) +
    (p.white === plumage.white ? 3 : 0) +
    (!!p.dilute === plumage.dilute ? 4 : 0);
  const best = Math.max(...SAMPLE_PHOTOS.map(score));
  const top = SAMPLE_PHOTOS.filter((p) => score(p) === best);
  return top[h % top.length];
}

/** The sample photo a bird shows, or null when it has an uploaded photograph. */
export function sampleFor(bird: {
  id?: string | null;
  name?: string | null;
  ringNumber?: string | null;
  color?: string | null;
  pattern?: string | null;
  images?: unknown[] | null;
}) {
  if (bird.images?.length) return null;
  const plumage = describePlumage(bird.color, bird.pattern);
  return samplePhotoFor(plumage, bird.id || bird.ringNumber || bird.name || 'bird');
}

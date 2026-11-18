import { useEffect, useState } from 'react';
import { Bird as BirdIcon } from 'lucide-react';
import { photoUrl } from '../lib/api';
import './BirdArtwork.css';

type BirdVisual = {
  name?: string | null;
  color?: string | null;
  pattern?: string | null;
  sex?: string | null;
  ringNumber?: string | null;
  images?: Array<{ id: string; alt?: string | null; isPrimary?: boolean | null }> | null;
};

// Use an illustration matching recorded color when known. If color is absent,
// pick a stable example by ring number (never presented as the actual bird).
const illustrations = [
  '/illustrations/blue-check.webp',
  '/illustrations/blue-bar.webp',
  '/illustrations/pied.webp',
  '/illustrations/silver.webp',
  '/illustrations/red.webp',
  '/illustrations/dark.webp',
];
function genericIllustration(bird: BirdVisual) {
  const key = bird.ringNumber || bird.name || 'unknown';
  let hash = 5381;
  for (let i = 0; i < key.length; i++) hash = (hash * 33) ^ key.charCodeAt(i);
  return illustrations[(hash >>> 0) % illustrations.length];
}
export function representativeImage(bird: BirdVisual): string | null {
  const traits = [bird.color, bird.pattern].filter(Boolean).join(' ').toLowerCase().trim();
  if (!traits || /^(unknown|unverified|unspecified|not recorded|n\/?a)$/i.test(traits))
    return genericIllustration(bird);
  if (/silver|dilut|pale|khaki/.test(traits)) return '/illustrations/silver.webp';
  if (/recessive red|ash.?red|red|brown|chocolate|mealy/.test(traits))
    return '/illustrations/red.webp';
  if (/pied|white|grizzle|fleck|mottle/.test(traits)) return '/illustrations/pied.webp';
  if (/black|dark|zwart/.test(traits)) return '/illustrations/dark.webp';
  if (/check|checker|chequer/.test(traits)) return '/illustrations/blue-check.webp';
  if (/blue|bar|grey|gray/.test(traits)) return '/illustrations/blue-bar.webp';
  return genericIllustration(bird);
}

/** Actual uploaded bird photos take precedence. Other images are clearly labeled reference illustrations. */
export function BirdArtwork({ bird, showLabel = true }: { bird: BirdVisual; showLabel?: boolean }) {
  const image = bird.images?.find((i) => i.isPrimary) ?? bird.images?.[0];
  const [badUpload, setBadUpload] = useState(false);
  const [badReference, setBadReference] = useState(false);
  useEffect(() => {
    setBadUpload(false);
    setBadReference(false);
  }, [image?.id, bird.ringNumber, bird.color, bird.pattern]);
  const representative = representativeImage(bird);
  const actual = image && !badUpload;
  const ref = !actual && !badReference ? representative : null;
  const source = actual ? photoUrl(image.id) : ref;
  const placeholder = !source;
  const label = actual ? null : ref ? 'Illustration · not this bird' : 'Photo unavailable';
  return (
    <div
      className={`av-bird-artwork ${actual ? 'av-bird-artwork-photo' : ref ? 'av-bird-artwork-reference' : 'av-bird-artwork-empty'}`}
    >
      {source ? (
        <img
          loading="lazy"
          src={source}
          alt={
            actual
              ? image.alt || `Uploaded photograph for ${bird.name || bird.ringNumber || 'bird'}`
              : `Illustrative pigeon image, not a verified photograph of ${bird.name || bird.ringNumber || 'this individual'}`
          }
          onError={() => {
            if (actual) setBadUpload(true);
            else setBadReference(true);
          }}
        />
      ) : (
        <div className="av-artwork-placeholder">
          <BirdIcon size={53} strokeWidth={1.15} aria-hidden="true" />
          <span>IMAGE NOT VERIFIED</span>
        </div>
      )}
      {showLabel && label && <span className="av-bird-artwork-label">{label}</span>}
    </div>
  );
}

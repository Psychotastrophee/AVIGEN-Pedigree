import { useMemo, useState } from 'react';
import { photoUrl } from '../lib/api';
import { describePlumage } from '../lib/plumage';
import { BirdPortrait } from './BirdPortrait';
import './BirdArtwork.css';

type BirdVisual = {
  id?: string | null;
  name?: string | null;
  color?: string | null;
  pattern?: string | null;
  ringNumber?: string | null;
  images?: Array<{ id: string; alt?: string | null; isPrimary?: boolean | null }> | null;
};

/**
 * An uploaded photograph always wins. Without one, the bird is drawn from its
 * recorded colour and pattern; unrecorded colour is drawn neutral and says so.
 */
export function BirdArtwork({ bird, showLabel = true }: { bird: BirdVisual; showLabel?: boolean }) {
  const image = bird.images?.find((i) => i.isPrimary) ?? bird.images?.[0];
  // Remember which upload failed, so a new image id is tried again automatically.
  const [failedImageId, setFailedImageId] = useState<string | null>(null);
  const plumage = useMemo(
    () => describePlumage(bird.color, bird.pattern),
    [bird.color, bird.pattern],
  );
  const name = bird.name || bird.ringNumber || 'this bird';

  if (image && image.id !== failedImageId)
    return (
      <div className="av-bird-artwork av-bird-artwork-photo">
        <img
          loading="lazy"
          src={photoUrl(image.id)}
          alt={image.alt || `Photograph of ${name}`}
          onError={() => setFailedImageId(image.id)}
        />
      </div>
    );

  const title = plumage.known
    ? `Illustration of ${name}, drawn from its recorded colour: ${plumage.label}`
    : `Illustration of ${name}; colour not recorded`;
  return (
    <div className={`av-bird-artwork ${plumage.known ? '' : 'av-bird-artwork-unknown'}`}>
      <BirdPortrait plumage={plumage} seed={bird.id || bird.ringNumber || name} title={title} />
      {showLabel && (
        <span className="av-bird-artwork-label">
          {plumage.known ? 'Illustrated from record' : 'Colour not recorded'}
        </span>
      )}
    </div>
  );
}

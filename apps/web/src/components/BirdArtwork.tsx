import { useMemo, useState } from 'react';
import { photoUrl } from '../lib/api';
import { describePlumage } from '../lib/plumage';
import { sampleCredit, samplePhotoFor, samplePhotoUrl } from '../lib/samplePhotos';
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
 * An uploaded photograph always wins. Without one, the bird shows a freely licensed
 * sample photo (matched to its recorded colour where possible) that is always labelled
 * as a sample. If that file cannot load, the bird is drawn from its recorded colour.
 */
export function BirdArtwork({
  bird,
  showLabel = true,
}: {
  bird: BirdVisual;
  /** Full "Sample photo" label; small thumbnails get a compact "Sample" tag instead. */
  showLabel?: boolean;
}) {
  const image = bird.images?.find((i) => i.isPrimary) ?? bird.images?.[0];
  // Remember which upload failed, so a new image id is tried again automatically.
  const [failedImageId, setFailedImageId] = useState<string | null>(null);
  const [sampleFailed, setSampleFailed] = useState(false);
  const plumage = useMemo(
    () => describePlumage(bird.color, bird.pattern),
    [bird.color, bird.pattern],
  );
  const name = bird.name || bird.ringNumber || 'this bird';
  const sample = useMemo(
    () => samplePhotoFor(plumage, bird.id || bird.ringNumber || name),
    [plumage, bird.id, bird.ringNumber, name],
  );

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

  if (!sampleFailed) {
    const credit = sampleCredit(sample);
    return (
      <div className="av-bird-artwork av-bird-artwork-sample">
        <img
          loading="lazy"
          src={samplePhotoUrl(sample)}
          alt={`Sample photo of a ${sample.subject}. It does not show ${name}.`}
          title={`Sample photo, not ${name}. ${credit}`}
          onError={() => setSampleFailed(true)}
        />
        <span className={`av-bird-artwork-label${showLabel ? '' : ' is-compact'}`}>
          {showLabel ? 'Sample photo' : 'Sample'}
        </span>
      </div>
    );
  }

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

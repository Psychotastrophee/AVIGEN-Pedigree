import { ExternalLink } from 'lucide-react';
import { SectionHeader } from '../components/Common';
import { SAMPLE_PHOTOS, samplePhotoUrl } from '../lib/samplePhotos';

export default function Credits() {
  return (
    <div className="page">
      <SectionHeader
        eyebrow="Photo credits"
        title="Sample photos"
        description="Birds without an uploaded photograph show one of these freely licensed pigeon photos, matched to the bird’s recorded colour where possible. They are examples only and do not show any bird in the directory."
      />
      <div className="credits-grid">
        {SAMPLE_PHOTOS.map((p) => (
          <figure key={p.file} className="credit-card">
            <img src={samplePhotoUrl(p)} alt={`Sample photo of a ${p.subject}`} loading="lazy" />
            <figcaption>
              <strong>{p.subject[0].toUpperCase() + p.subject.slice(1)}</strong>
              <span>
                Photo by{' '}
                <a href={p.source} target="_blank" rel="noreferrer">
                  {p.author} <ExternalLink size={12} />
                </a>
              </span>
              <span>
                <a href={p.licenseUrl} target="_blank" rel="noreferrer">
                  {p.license}
                </a>{' '}
                · Wikimedia Commons · cropped and resized
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="muted small credits-note">
        Photos licensed CC BY-SA are shared under the same licence in their adapted (cropped) form.
        Breeders and administrators can replace a sample by uploading a real photograph of the bird.
      </p>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { FadeIn, RevealWords } from './motionKit';
import PhotoRing from './PhotoRing';

const POINTS = [
  'Matched to the recorded colour and pattern where known',
  'Always labelled “Sample photo”, never passed off as the bird',
  'Replaced as soon as a real photograph is uploaded',
];

export default function Portraits() {
  return (
    <section className="hx-section pt-grid">
      <div className="pt-copy">
        <h2>
          <RevealWords text="A *picture* for every record" />
        </h2>
        <FadeIn delay={0.15} y={14}>
          <p>
            Most pedigree birds were never photographed. Until a real photograph is added, each bird
            shows a freely licensed sample photo of a similar pigeon, and says so plainly.
          </p>
          <ul className="pt-points">
            {POINTS.map((p) => (
              <li key={p}>
                <span>
                  <Check size={13} />
                </span>
                {p}
              </li>
            ))}
          </ul>
          <Link to="/birds" className="button button-dark button-lg pt-cta">
            Browse the directory <ArrowRight size={16} />
          </Link>
        </FadeIn>
      </div>
      <PhotoRing />
    </section>
  );
}

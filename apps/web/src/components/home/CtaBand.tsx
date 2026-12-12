import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCurrentUser } from '../../lib/useCurrentUser';
import { FadeIn, RevealWords } from './motionKit';

export default function CtaBand() {
  const { data } = useCurrentUser();
  const signedIn = !!data?.user;
  return (
    <section className="hx-section">
      <FadeIn className="cta-band">
        <svg
          className="hx-arcs"
          viewBox="0 0 1000 400"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <circle cx="500" cy="620" r="520" />
          <circle cx="500" cy="620" r="400" />
        </svg>
        <h2>
          <RevealWords text={signedIn ? 'Plan your next *round*' : 'Start your loft’s *record*'} />
        </h2>
        <p>
          {signedIn
            ? 'Add birds to your loft, record pairs and clutches, and submit records for review.'
            : 'Create an account to keep a private loft notebook and submit your birds for verification.'}
        </p>
        <div className="hx-actions">
          {signedIn ? (
            <Link className="button button-dark button-lg" to="/dashboard">
              Go to my aviary <ArrowRight size={16} />
            </Link>
          ) : (
            <Link className="button button-dark button-lg" to="/register">
              Create an account <ArrowRight size={16} />
            </Link>
          )}
          <Link className="button button-glass button-lg" to="/birds">
            Explore the directory
          </Link>
        </div>
      </FadeIn>
    </section>
  );
}

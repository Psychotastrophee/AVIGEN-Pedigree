import { useState, type ReactNode } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { FadeIn } from './motionKit';

/** The home card that was last opened, so it can "land" when the visitor comes back. */
let lastLaunched: string | null = null;

/**
 * A card's title link. It covers the whole card, and on click the card lifts
 * towards the visitor while the page transition carries them to the module.
 */
export function CardLink({ id, to, children }: { id: string; to: string; children: string }) {
  return (
    <Link
      to={to}
      className="card-link"
      onClick={(event) => {
        lastLaunched = id;
        event.currentTarget.closest('.bezel, .bn-tile')?.classList.add('is-launching');
      }}
    >
      {children}
      <ArrowUpRight className="card-link-arrow" size={18} aria-hidden="true" />
    </Link>
  );
}

/**
 * A home card. When the visitor comes back with the Back button, the card they
 * opened settles back into place so they can see where they left off.
 */
export function HomeCard({
  id,
  delay,
  className,
  children,
}: {
  id: string;
  delay: number;
  className: string;
  children: ReactNode;
}) {
  const navigation = useNavigationType();
  const [landing] = useState(() => navigation === 'POP' && lastLaunched === id);
  return (
    <FadeIn delay={delay} className={`${className}${landing ? ' is-landing' : ''}`}>
      {children}
    </FadeIn>
  );
}

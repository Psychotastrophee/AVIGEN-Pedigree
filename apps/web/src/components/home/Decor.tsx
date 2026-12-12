import { useMemo, type ReactNode } from 'react';
import { describePlumage } from '../../lib/plumage';
import { BirdPortrait } from '../BirdPortrait';
import { BirdArtwork } from '../BirdArtwork';

/** A generated portrait for a plumage description: an illustration, not a real bird. */
export function PlumageDisc({
  color,
  pattern,
  className = '',
}: {
  color: string;
  pattern?: string;
  className?: string;
}) {
  const plumage = useMemo(() => describePlumage(color, pattern), [color, pattern]);
  return (
    <span className={`disc ${className}`}>
      <BirdPortrait
        plumage={plumage}
        seed={`${color}-${pattern ?? ''}`}
        title={`Illustration of a ${color.toLowerCase()} pigeon`}
      />
    </span>
  );
}

/** A real bird's portrait (photo or illustration) cropped to a circle. */
export function BirdDisc({
  bird,
  className = '',
}: {
  bird: Parameters<typeof BirdArtwork>[0]['bird'];
  className?: string;
}) {
  return (
    <span className={`disc ${className}`}>
      <BirdArtwork bird={bird} showLabel={false} />
    </span>
  );
}

/** Rounded app window with traffic-light dots. */
export function WindowFrame({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`window-frame ${className}`}>
      <div className="window-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      {children}
    </div>
  );
}

/** Tiny phone status bar icons, drawn rather than loaded. */
export function StatusIcons() {
  return (
    <svg width="54" height="12" viewBox="0 0 54 12" aria-hidden="true">
      <rect x="0" y="7" width="3" height="5" rx="1" fill="currentColor" />
      <rect x="4.5" y="5" width="3" height="7" rx="1" fill="currentColor" />
      <rect x="9" y="3" width="3" height="9" rx="1" fill="currentColor" />
      <rect x="13.5" y="1" width="3" height="11" rx="1" fill="currentColor" />
      <path
        d="M21 4.5a9 9 0 0 1 12 0l-1.4 1.5a7 7 0 0 0-9.2 0Zm2.8 3a5 5 0 0 1 6.4 0L27 11Z"
        fill="currentColor"
      />
      <rect x="37" y="1.5" width="15" height="9" rx="2.5" fill="none" stroke="currentColor" />
      <rect x="38.8" y="3.3" width="11.4" height="5.4" rx="1.2" fill="currentColor" />
    </svg>
  );
}

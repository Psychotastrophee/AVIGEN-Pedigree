import { Link } from 'react-router-dom';
import './BrandIdentity.css';

type BrandIdentityProps = { compact?: boolean; onClick?: () => void };

/** One AVIGEN mark shared by the site header and footer. */
export default function BrandIdentity({ compact = false, onClick }: BrandIdentityProps) {
  return (
    <Link
      to="/"
      onClick={onClick}
      aria-label="AVIGEN — Home"
      className={`avigen-logo${compact ? ' avigen-logo--compact' : ''}`}
    >
      <span className="avigen-logo__mark" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M11 38.5c8.5-3 14.9-15 31.5-18.7-3 6.8-8.1 13-15.6 17.9 8.8-1 15.8-2.4 24.6-8.8-6.5 14.4-19.2 22.5-35.6 17.3l10.1-8.1Z"
            fill="#F5F5F3"
          />
          <path d="m12.1 46.7 21.3-12.2" stroke="#FF5722" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="47.3" cy="16.4" r="5.5" fill="#FF5722" />
        </svg>
      </span>
      <span className="avigen-logo__copy">
        <span className="avigen-logo__name">
          AVI<span>GEN</span>
          <span className="avigen-logo__dot">.</span>
        </span>
        {!compact && <span className="avigen-logo__tagline">AVIAN BREEDING INTELLIGENCE</span>}
      </span>
    </Link>
  );
}

import { Link } from 'react-router-dom';
import { ArrowUpRight, GitFork, ShieldCheck } from 'lucide-react';
import './PedigreeHero.css';

/**
 * Homepage pedigree illustration, not a live pedigree of a particular bird.
 * Replace the parent labels with API data only when real relationships are available.
 */
export default function PedigreeHero() {
  return (
    <section
      className="folder-card pedigree-hero-card grid-bg"
      aria-label="Illustration of the avian family tree explorer"
    >
      <div className="pedigree-hero-top">
        <div className="pedigree-hero-badge">
          <GitFork size={15} strokeWidth={2.3} />
          <span>
            FAMILY
            <br />
            <strong>TREE</strong>
          </span>
        </div>
        <span className="pedigree-hero-kicker">FROM BIRD TO BLOODLINE</span>
      </div>
      <div className="pedigree-hero-chart">
        <svg
          viewBox="0 0 500 225"
          role="img"
          aria-labelledby="pedigree-hero-title pedigree-hero-desc"
        >
          <title id="pedigree-hero-title">Three-generation sample pigeon pedigree</title>
          <desc id="pedigree-hero-desc">
            One selected pigeon connects to its sire and dam, and then to four grandparents.
          </desc>
          <g
            className="pedigree-wires"
            fill="none"
            stroke="#89847c"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M138 113 H158 V65 H184" />
            <path d="M158 113 V166 H184" />
            <path d="M309 65 H327 V33 H349" />
            <path d="M327 65 V93 H349" />
            <path d="M309 166 H327 V143 H349" />
            <path d="M327 166 V202 H349" />
          </g>
          <g>
            <rect x="8" y="82" width="130" height="62" rx="13" fill="#FF5722" />
            <circle cx="31" cy="104" r="10" fill="#ffffff" opacity=".22" />
            <path d="M26 105 Q31 95 36 105 Q31 113 26 105" fill="white" />
            <text x="47" y="106" className="pedigree-node-main">
              YOUR BIRD
            </text>
            <text x="22" y="126" className="pedigree-node-sub-light">
              Selected pigeon
            </text>
            <rect x="184" y="38" width="125" height="54" rx="11" fill="#DCE9F4" stroke="#A4C2DB" />
            <text x="197" y="59" className="pedigree-node-title">
              SIRE ♂
            </text>
            <text x="197" y="76" className="pedigree-node-sub">
              Father's lineage
            </text>
            <rect x="184" y="139" width="125" height="54" rx="11" fill="#F6E0E1" stroke="#DEB4B8" />
            <text x="197" y="160" className="pedigree-node-title">
              DAM ♀
            </text>
            <text x="197" y="177" className="pedigree-node-sub">
              Mother's lineage
            </text>
            {[
              { y: 8, label: 'GRANDSIRE', id: 'A' },
              { y: 69, label: 'GRANDDAM', id: 'B' },
              { y: 119, label: 'GRANDSIRE', id: 'C' },
              { y: 180, label: 'GRANDDAM', id: 'D' },
            ].map((item) => (
              <g key={item.id}>
                <rect
                  x="349"
                  y={item.y}
                  width="142"
                  height="44"
                  rx="10"
                  fill="#FFFFFF"
                  stroke="#DCD5C9"
                />
                <circle
                  cx="366"
                  cy={item.y + 21}
                  r="8"
                  fill={item.id === 'A' || item.id === 'C' ? '#DCE9F4' : '#F6E0E1'}
                />
                <text x="382" y={item.y + 18} className="pedigree-ancestor-label">
                  {item.label}
                </text>
                <text x="382" y={item.y + 31} className="pedigree-node-sub">
                  Previous generation
                </text>
              </g>
            ))}
          </g>
        </svg>
      </div>
      <div className="pedigree-hero-bottom">
        <div className="pedigree-hero-caption">
          <span>01 / 05</span>
          <strong>Every generation connected.</strong>
          <small>Trace ancestors, colors and bloodlines.</small>
        </div>
        <Link to="/birds" className="pedigree-hero-link" aria-label="Explore pigeon pedigrees">
          <ArrowUpRight size={18} />
        </Link>
      </div>
      <div className="pedigree-hero-trust">
        <ShieldCheck size={13} /> Illustrative family tree · Verified records in directory
      </div>
    </section>
  );
}

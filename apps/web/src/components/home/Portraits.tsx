import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Check, Feather } from 'lucide-react';
import { EASE } from '../../lib/motion';
import { FadeIn, RevealWords } from './motionKit';

/** Sample photos of common plumages, placed as a loose cluster. */
const CLUSTER: Array<{
  file: string;
  label: string;
  x: number;
  y: number;
  size: number;
  fade?: boolean;
}> = [
  { file: 'blue-bar.jpg', label: 'Blue bar', x: 12, y: 14, size: 150 },
  { file: 'red-check-pied.jpg', label: 'Red check pied', x: 40, y: 4, size: 150 },
  { file: 'black.jpg', label: 'Black', x: 2, y: 44, size: 150 },
  { file: 'blue-grizzle.jpg', label: 'Grizzle', x: 24, y: 70, size: 150 },
  { file: 'blue-checker-hen.jpg', label: 'Blue checker', x: 48, y: 62, size: 150 },
  { file: 'mealy-homer.jpg', label: 'Mealy', x: 70, y: 10, size: 130, fade: true },
  { file: 'dark-white-flight.jpg', label: 'White flight', x: 78, y: 42, size: 120, fade: true },
  { file: 'white-homer.jpg', label: 'White', x: 72, y: 72, size: 120, fade: true },
];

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
      <div className="pt-cluster" aria-label="Sample photos of pigeon plumages" role="img">
        {CLUSTER.map((c, i) => (
          <motion.div
            key={c.file}
            className={`pt-item ${c.fade ? 'is-faded' : ''}`}
            style={{ left: `${c.x}%`, top: `${c.y}%`, width: c.size, height: c.size }}
            initial={{ opacity: 0, scale: 0.7 }}
            whileInView={{ opacity: c.fade ? 0.4 : 1, scale: 1 }}
            viewport={{ once: true, margin: '0px 0px -15% 0px' }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.1 + i * 0.08 }}
          >
            <div className={`pt-float float-${['a', 'b', 'c'][i % 3]}`}>
              <span className="disc disc-photo">
                <img src={`/sample-photos/${c.file}`} alt="" loading="lazy" />
              </span>
              <span className="pt-caption">{c.label}</span>
            </div>
          </motion.div>
        ))}
        <motion.span
          className="pt-core"
          initial={{ opacity: 0, scale: 0.5, rotate: -12 }}
          whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
          viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.5 }}
        >
          <Feather size={26} />
        </motion.span>
      </div>
    </section>
  );
}

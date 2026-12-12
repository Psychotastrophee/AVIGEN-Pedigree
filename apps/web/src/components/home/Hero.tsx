import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, ChevronRight, GitBranch, Percent, ShieldCheck } from 'lucide-react';
import type { BirdSummary, PedigreeNode } from '../../lib/api';
import { EASE } from '../../lib/motion';
import { usePedigree, usePedigreeAnalysis } from '../../lib/usePedigree';
import { BirdArtwork } from '../BirdArtwork';
import { BirdDisc, StatusIcons } from './Decor';
import { RevealWords } from './motionKit';

const percent = (v: number) =>
  v === 0 ? '0%' : v < 0.001 ? '<0.1%' : `${(v * 100).toFixed(v < 0.1 ? 2 : 1)}%`;

const sexLabel = (sex?: string) =>
  sex === 'MALE' ? '♂ Male' : sex === 'FEMALE' ? '♀ Female' : null;

function ParentRow({
  role,
  node,
  delay,
}: {
  role: 'Sire' | 'Dam';
  node?: PedigreeNode;
  delay: number;
}) {
  return (
    <motion.div
      className={`phone-row ${node ? (role === 'Sire' ? 'is-sire' : 'is-dam') : 'is-empty'}`}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: EASE, delay }}
    >
      <div className="phone-row-text">
        <small>{role}</small>
        <strong title={node?.name}>{node ? node.name : 'Not recorded'}</strong>
        {node && <span>{node.ringNumber}</span>}
      </div>
      {node && <BirdDisc bird={node} className="phone-row-disc" />}
    </motion.div>
  );
}

/** A phone showing a real published bird's pedigree, as AVIGEN draws it. */
function PhonePedigree({ bird }: { bird?: BirdSummary }) {
  const { data } = usePedigree(bird?.id ?? '');
  const analysis = usePedigreeAnalysis(data);
  const byId = new Map(data?.nodes.map((n) => [n.id, n]) ?? []);
  const root = data ? byId.get(data.rootId) : undefined;
  const sire = root?.fatherId ? byId.get(root.fatherId) : undefined;
  const dam = root?.motherId ? byId.get(root.motherId) : undefined;
  const grand = [sire?.fatherId, sire?.motherId, dam?.fatherId, dam?.motherId].map((id) =>
    id ? byId.get(id) : undefined,
  );
  const shown = root ?? bird;

  return (
    <div className="phone">
      <div className="phone-island" aria-hidden="true" />
      <div className="phone-screen">
        <div className="phone-status" aria-hidden="true">
          <span>9:41</span>
          <StatusIcons />
        </div>
        <div className="phone-appbar">
          <span>
            <GitBranch size={16} /> Pedigree
          </span>
          {shown && (
            <Link to={`/birds/${shown.id}/pedigree`} tabIndex={-1}>
              Full tree <ChevronRight size={14} />
            </Link>
          )}
        </div>
        {shown ? (
          <>
            <motion.div
              className="phone-hero-card"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.75 }}
            >
              <div className="phone-hero-photo">
                <BirdArtwork bird={shown} showLabel={false} />
              </div>
              <div>
                <strong>{shown.name}</strong>
                <span>{shown.ringNumber}</span>
                <div className="phone-chips">
                  <em className="chip-ok">
                    <ShieldCheck size={11} /> Verified
                  </em>
                  {sexLabel(shown.sex) && <em>{sexLabel(shown.sex)}</em>}
                </div>
              </div>
            </motion.div>
            <ParentRow role="Sire" node={sire} delay={0.9} />
            <ParentRow role="Dam" node={dam} delay={1.0} />
            <motion.div
              className="phone-row is-grand"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 1.1 }}
            >
              <div className="phone-row-text">
                <small>Grandparents</small>
                <strong>{grand.filter(Boolean).length} of 4 on record</strong>
              </div>
              <div className="phone-grand-discs">
                {grand.map((g, i) =>
                  g ? <BirdDisc key={i} bird={g} /> : <i key={i} className="disc disc-empty" />,
                )}
              </div>
            </motion.div>
            {analysis && (
              <div className="phone-foot">
                COI <b>{percent(analysis.coi)}</b> · {analysis.common.length} shared ancestors
              </div>
            )}
          </>
        ) : (
          <div className="phone-skeleton skeleton" />
        )}
      </div>
    </div>
  );
}

export default function Hero({ featured }: { featured?: BirdSummary }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  // As the hero scrolls away the phone rises out of the panel and the chips drift apart.
  const phoneY = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : -170]);
  const chipsUp = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : -90]);
  const chipsDown = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 50]);
  const { data } = usePedigree(featured?.id ?? '');
  const analysis = usePedigreeAnalysis(data);
  const knownFirstTwo = analysis
    ? analysis.completeness.byGeneration.slice(0, 2).reduce((sum, g) => sum + g.known, 0)
    : undefined;

  return (
    <section className="hx" ref={ref}>
      <div className="hx-panel">
        <svg
          className="hx-arcs"
          viewBox="0 0 1000 600"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          {[560, 430].map((r, i) => (
            <motion.circle
              key={r}
              cx="500"
              cy="790"
              r={r}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 2.2, ease: EASE, delay: 0.3 + i * 0.25 }}
            />
          ))}
        </svg>

        <div className="hx-copy">
          <motion.span
            className="hx-badge"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <i /> Stop the genetic guesswork
          </motion.span>
          <h1>
            <RevealWords text={'Pedigrees you can *trust*,\npairings you can *predict*.'} onMount />
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.55 }}
          >
            Trace verified racing pigeon bloodlines, see how closely a pair is related before you
            breed it, and get the documented inheritance odds for the next round.
          </motion.p>
          <motion.div
            className="hx-actions"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.7 }}
          >
            <Link className="button button-dark button-lg" to="/birds">
              Explore the directory <ArrowRight size={16} />
            </Link>
            <Link className="button button-glass button-lg" to="/simulator">
              Try the pairing lab
            </Link>
          </motion.div>
        </div>

        <div className="hx-stage">
          <motion.div className="hx-phone" style={{ y: phoneY }}>
            <motion.div
              initial={{ opacity: 0, y: 120 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.1, ease: EASE, delay: 0.45 }}
            >
              <PhonePedigree bird={featured} />
            </motion.div>
          </motion.div>

          {analysis && (
            <>
              <motion.div className="hx-chip hx-chip-left" style={{ y: chipsUp }}>
                <motion.div
                  className="hx-chip-pop"
                  initial={{ opacity: 0, scale: 0.9, x: 20 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  transition={{ duration: 0.8, ease: EASE, delay: 1.3 }}
                >
                  <div className="hx-chip-inner float-a">
                    <span className="hx-chip-icon">
                      <Percent size={16} />
                    </span>
                    <span>
                      <small>Inbreeding (COI)</small>
                      <b>{percent(analysis.coi)}</b>
                    </span>
                  </div>
                </motion.div>
              </motion.div>
              <motion.div className="hx-chip hx-chip-right" style={{ y: chipsDown }}>
                <motion.div
                  className="hx-chip-pop"
                  initial={{ opacity: 0, scale: 0.9, x: -20 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  transition={{ duration: 0.8, ease: EASE, delay: 1.45 }}
                >
                  <div className="hx-chip-inner float-b">
                    <span>
                      <small>Ancestors on record</small>
                      <b>{knownFirstTwo} of 6</b>
                      <span className="hx-chip-meter">
                        <motion.i
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: (knownFirstTwo ?? 0) / 6 }}
                          transition={{ duration: 1.2, ease: EASE, delay: 1.8 }}
                        />
                      </span>
                    </span>
                  </div>
                </motion.div>
              </motion.div>
              <motion.div className="hx-chip hx-chip-right-low" style={{ y: chipsUp }}>
                <motion.div
                  className="hx-chip-pop"
                  initial={{ opacity: 0, scale: 0.9, x: -20 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  transition={{ duration: 0.8, ease: EASE, delay: 1.6 }}
                >
                  <div className="hx-chip-inner float-c">
                    <span className="hx-chip-icon is-ok">
                      <ShieldCheck size={16} />
                    </span>
                    <span>
                      <small>Record status</small>
                      <b>Admin verified</b>
                    </span>
                  </div>
                </motion.div>
              </motion.div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

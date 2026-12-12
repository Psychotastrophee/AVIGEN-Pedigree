import { Fragment, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { EASE } from '../../lib/motion';

const VIEWPORT = { once: true, margin: '0px 0px -12% 0px' } as const;

/** Fades and lifts its children in the first time they scroll into view. */
export function FadeIn({
  children,
  delay = 0,
  y = 22,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT}
      transition={{ duration: 0.8, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Splits heading text into lines of words. Splitting on spaces first keeps
 * punctuation attached to its word ("*trust*,"); asterisks then toggle the
 * accent, and the accent carries across words until it is closed.
 */
function splitWords(text: string) {
  let index = 0;
  let accent = false;
  return text.split('\n').map((line) =>
    line
      .split(' ')
      .filter(Boolean)
      .map((token) => {
        const parts = token.split('*').map((piece, i) => {
          if (i > 0) accent = !accent;
          return { piece, accent };
        });
        return { parts: parts.filter((p) => p.piece), n: index++ };
      }),
  );
}

/**
 * Reveals a heading word by word with a soft blur. Wrap words in *asterisks*
 * to give them the orange gradient, and use "\n" for a line break.
 */
export function RevealWords({
  text,
  onMount = false,
  delay = 0,
}: {
  text: string;
  /** Animate immediately (hero) instead of when scrolled into view. */
  onMount?: boolean;
  delay?: number;
}) {
  const lines = splitWords(text);
  const trigger = onMount
    ? { animate: 'shown' as const }
    : { whileInView: 'shown' as const, viewport: VIEWPORT };

  return (
    <motion.span className="reveal-words" initial="hidden" {...trigger}>
      {lines.map((words, li) => (
        <Fragment key={li}>
          {li > 0 && <br />}
          {words.map(({ parts, n }) => (
            <Fragment key={n}>
              <motion.span
                className="reveal-word"
                variants={{
                  hidden: { opacity: 0, y: '0.35em', filter: 'blur(10px)' },
                  shown: { opacity: 1, y: 0, filter: 'blur(0px)' },
                }}
                transition={{ duration: 0.7, ease: EASE, delay: delay + n * 0.055 }}
              >
                {parts.map((p, i) =>
                  p.accent ? (
                    <span key={i} className="text-grad">
                      {p.piece}
                    </span>
                  ) : (
                    p.piece
                  ),
                )}
              </motion.span>{' '}
            </Fragment>
          ))}
        </Fragment>
      ))}
    </motion.span>
  );
}

/** Centred section heading in the style used across the home page. */
export function SectionTitle({ title, lede }: { title: string; lede?: string }) {
  return (
    <header className="hx-section-title">
      <h2>
        <RevealWords text={title} />
      </h2>
      {lede && (
        <FadeIn delay={0.25} y={12}>
          <p>{lede}</p>
        </FadeIn>
      )}
    </header>
  );
}

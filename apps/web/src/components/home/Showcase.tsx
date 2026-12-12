import { motion } from 'motion/react';
import { Check, Egg, Image, Paperclip, Plus, SendHorizontal } from 'lucide-react';
import { EASE } from '../../lib/motion';
import { useCurrentUser } from '../../lib/useCurrentUser';
import { PlumageDisc } from './Decor';
import { CardLink, HomeCard } from './CardLink';
import { SectionTitle } from './motionKit';

const VIEW = { once: true, margin: '0px 0px -15% 0px' } as const;

/** Card 1: a record going through review, like a short conversation. */
function ReviewThread() {
  const pop = (delay: number) => ({
    initial: { opacity: 0, y: 12, scale: 0.97 },
    whileInView: { opacity: 1, y: 0, scale: 1 },
    viewport: VIEW,
    transition: { duration: 0.55, ease: EASE, delay },
  });
  return (
    <div className="sc-thread">
      <motion.div className="sc-bubble" {...pop(0.1)}>
        Submitted a <b>new record</b> for review
      </motion.div>
      <motion.div className="sc-bubble" {...pop(0.45)}>
        Ring number and parents checked against the source documents.
      </motion.div>
      <motion.div
        className="sc-verified"
        initial={{ opacity: 0, scale: 0.6 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={VIEW}
        transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.9 }}
      >
        <Check size={14} /> Verified
      </motion.div>
      <div className="sc-input" aria-hidden="true">
        <span>Add a review note…</span>
        <Paperclip size={16} />
        <SendHorizontal size={16} />
      </div>
    </div>
  );
}

/** Card 2: a stack of pairing cards that fans out on hover. */
function PairingStack() {
  return (
    <div className="sc-odds">
      <div className="sc-odds-figure">
        <strong>50%</strong>
        <span>of daughters dilute</span>
      </div>
      <div className="sc-stack">
        <span className="sc-card sc-card-back" />
        <span className="sc-card sc-card-mid" />
        <div className="sc-card sc-card-front">
          <div className="sc-card-top">
            <span className="sc-ring" aria-hidden="true" />
            <span className="sc-sexes" aria-hidden="true">
              <i>♂</i>
              <i>♀</i>
            </span>
          </div>
          <code>♂ D/d &nbsp;×&nbsp; ♀ D/W</code>
          <small>Z-linked dilute · Pairing lab</small>
        </div>
      </div>
    </div>
  );
}

/** Card 3: a private breeding pair in the loft notebook. */
function LoftNote() {
  return (
    <div className="sc-loft">
      <div className="sc-loft-top">
        <span className="sc-add">
          <Plus size={14} /> Add bird
        </span>
        <span className="sc-discs">
          <PlumageDisc color="Blue bar" />
          <PlumageDisc color="Red check" />
          <PlumageDisc color="Silver" />
          <PlumageDisc color="Black" />
          <em>+2</em>
        </span>
      </div>
      <motion.div
        className="sc-note"
        initial={{ opacity: 0, y: 26, rotate: -1.5 }}
        whileInView={{ opacity: 1, y: 0, rotate: 0 }}
        viewport={VIEW}
        transition={{ duration: 0.8, ease: EASE, delay: 0.2 }}
      >
        <span className="sc-tag">Draft</span>
        <strong>2027 foundation pair</strong>
        <p>Pair notes, clutches and photos stay private until you submit them.</p>
        <div className="sc-note-foot">
          <span className="sc-discs sc-discs-sm">
            <PlumageDisc color="Blue check" />
            <PlumageDisc color="Mealy" />
          </span>
          <span>
            <Egg size={14} /> 3 clutches
          </span>
          <span>
            <Image size={14} /> 4 photos
          </span>
        </div>
      </motion.div>
    </div>
  );
}

const CARDS = [
  {
    title: 'Reviewed before it’s published',
    to: '/birds',
    text: 'Every public record is checked by an administrator against its ring and source documents.',
    body: <ReviewThread />,
  },
  {
    title: 'Odds, not opinions',
    to: '/simulator',
    text: 'The pairing lab works out offspring odds for recessive red and Z-linked dilute, keeping carriers and unknowns apart.',
    body: <PairingStack />,
  },
  {
    title: 'A private loft notebook',
    to: 'aviary',
    text: 'Keep birds, pairs and clutches to yourself, then submit records for review when you’re ready.',
    body: <LoftNote />,
  },
];

export default function Showcase() {
  const { data: me } = useCurrentUser();
  // The notebook lives in the aviary; visitors without an account are sent to sign up.
  const resolve = (to: string) => (to === 'aviary' ? (me?.user ? '/dashboard' : '/register') : to);
  return (
    <section className="hx-section">
      <SectionTitle
        title="Built for *serious* lofts"
        lede="Records you can rely on, genetics you can explain, and a private place to plan the next round."
      />
      <div className="sc-grid">
        {CARDS.map((card, i) => (
          <HomeCard key={card.title} id={card.title} delay={i * 0.1} className="bezel">
            <div className="bezel-screen">{card.body}</div>
            <h3>
              <CardLink id={card.title} to={resolve(card.to)}>
                {card.title}
              </CardLink>
            </h3>
            <p>{card.text}</p>
          </HomeCard>
        ))}
      </div>
    </section>
  );
}

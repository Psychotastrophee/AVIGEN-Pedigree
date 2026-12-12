import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { EASE } from '../../lib/motion';
import { MAX_GENERATIONS } from '../../lib/pedigreeLayout';
import { FadeIn, SectionTitle } from './motionKit';

const FAQ = [
  {
    q: 'What is the inbreeding coefficient (COI)?',
    a: 'It is the probability that a bird inherited two identical copies of a gene from an ancestor shared by its sire and dam. AVIGEN calculates it with Wright’s method from the ancestors on record, so missing ancestors can make it read lower than the truth.',
  },
  {
    q: 'How does a record become verified?',
    a: 'Breeders submit records from their private loft. An administrator checks the ring number, parents and source documents before the record is published in the directory.',
  },
  {
    q: 'Can other people see the birds in my loft?',
    a: 'Not until you submit them. Birds, collections, breeding pairs and saved calculations in your loft are private to your account.',
  },
  {
    q: 'Which genetics does the pairing lab cover?',
    a: 'Recessive red and Z-linked (sex-linked) dilute. Results keep visual birds, carriers and unknown genotypes apart instead of guessing what nobody has recorded.',
  },
  {
    q: 'Why does a bird show a “Sample photo”?',
    a: 'Until a breeder or administrator uploads a real photograph, each bird shows a freely licensed photo of another pigeon, matched to its recorded colour where possible. It is labelled “Sample photo” because it is not that bird. The photographers are credited on the Photo credits page.',
  },
  {
    q: 'How far back can a pedigree go?',
    a: `Up to ${MAX_GENERATIONS} generations are traced. The family tree shows three to five at a time, and any branch can be expanded further.`,
  },
];

function Item({
  q,
  a,
  open,
  onToggle,
}: {
  q: string;
  a: string;
  open: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <div className={`fq-item ${open ? 'is-open' : ''}`}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span>{q}</span>
        <motion.span
          className="fq-icon"
          animate={{ rotate: open ? 45 : 0 }}
          transition={{ duration: 0.3, ease: EASE }}
        >
          <Plus size={18} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            role="region"
            className="fq-answer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            <p>{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="hx-section">
      <SectionTitle
        title="Frequently *asked* questions"
        lede="How the records, the genetics and your private loft work."
      />
      <FadeIn className="fq-list">
        {FAQ.map((item, i) => (
          <Item
            key={item.q}
            {...item}
            open={open === i}
            onToggle={() => setOpen(open === i ? null : i)}
          />
        ))}
      </FadeIn>
    </section>
  );
}

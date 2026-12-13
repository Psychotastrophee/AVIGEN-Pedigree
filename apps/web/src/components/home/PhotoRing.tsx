import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type SyntheticEvent,
} from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Feather } from 'lucide-react';
import { get, photoUrl, type BirdSummary, type Paginated } from '../../lib/api';
import { SAMPLE_PHOTOS, sampleFor, samplePhotoUrl } from '../../lib/samplePhotos';
import { EASE, useReducedMotion } from '../../lib/motion';

/** Photos on the ring at once, spaced evenly. */
const SLOTS = 8;
const STEP = 360 / SLOTS;
/** Records per request; the largest page the API serves. */
const PAGE_SIZE = 48;
/** Idle spin: one turn a minute, in degrees per millisecond. */
const AUTO_SPEED = 360 / 60000;
/** Fastest fling after a drag, in degrees per millisecond. */
const MAX_FLING = 1.2;
/** A press that moves less than this many pixels is a tap, not a drag. */
const TAP_SLOP = 6;
/** Photos further than this from the top are in the shadow and can't be picked. */
const SHADOW_FROM = 135;

/** What one photo on the ring shows. */
type Entry = {
  key: string;
  name: string;
  /** Ring number, or "Sample photo" when the bird has no photograph yet. */
  meta: string;
  src: string;
  alt: string;
  /** The bird's page; null for the stand-in photos shown when the directory is empty. */
  to: string | null;
};

const mod = (n: number, m: number) => ((n % m) + m) % m;
/** Wraps an angle into -180…180 degrees. */
const wrap = (deg: number) => mod(deg + 180, 360) - 180;

/**
 * Each slot shows one bird from an endless strip: bird `order` sits at ring angle
 * `angle - order × STEP`. A slot holds the strip position nearest the top, so it
 * moves on to the next (or previous) bird exactly as it passes the bottom of the
 * ring, where it is fully in shadow. Turning forwards walks through the directory,
 * newest first; turning back walks the other way, and both wrap around.
 */
const slotOrders = (angle: number) =>
  Array.from({ length: SLOTS }, (_, i) => -(i + SLOTS * Math.round(-(angle + i * STEP) / 360)));
const sameOrders = (a: number[], b: number[]) => a.every((v, i) => v === b[i]);

function toEntry(bird: BirdSummary): Entry {
  const image = bird.images?.find((i) => i.isPrimary) ?? bird.images?.[0];
  const to = `/birds/${bird.id}`;
  if (image)
    return {
      key: bird.id,
      name: bird.name,
      meta: bird.ringNumber,
      src: photoUrl(image.id),
      alt: image.alt || `Photograph of ${bird.name}`,
      to,
    };
  const sample = sampleFor(bird) ?? SAMPLE_PHOTOS[0];
  return {
    key: bird.id,
    name: bird.name,
    meta: 'Sample photo',
    src: samplePhotoUrl(sample),
    alt: `Sample photo of a ${sample.subject}, standing in for ${bird.name}`,
    to,
  };
}

/** Shown only if the directory is empty or can't be reached. */
const FALLBACK: Entry[] = SAMPLE_PHOTOS.filter((p) => !/-2\.jpg$/.test(p.file)).map((p) => ({
  key: p.file,
  name: p.subject.charAt(0).toUpperCase() + p.subject.slice(1),
  meta: 'Sample photo',
  src: samplePhotoUrl(p),
  alt: `Sample photo of a ${p.subject}`,
  to: null,
}));

/** Sizes a photo so the whole of it fits inside the circle, corners touching the rim. */
const fitInside = (e: SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  const aspect = img.naturalWidth / img.naturalHeight || 1;
  const diagonal = Math.hypot(aspect, 1);
  img.style.width = `${(aspect / diagonal) * 100}%`;
  img.style.height = `${(1 / diagonal) * 100}%`;
};

/**
 * A ring of photos that walks through the whole bird directory. It turns slowly by
 * itself and can be spun by dragging with a mouse, finger or pen, flicked, or turned
 * with the arrow keys. The bottom third of the ring is in shadow; photos change to
 * the next bird there, out of sight, and their records and images are fetched ahead
 * of time. Tapping a photo stops the ring where it is, outlines the photo, and shows
 * the bird's name and a link to its page in the centre. Sizes are fractions of the
 * ring's width (CSS container units), so the circle is identical on every screen and
 * photos never overlap, even when enlarged on hover.
 */
export default function PhotoRing() {
  const ringRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const queryClient = useQueryClient();
  // The same request the home page makes for its recent birds, so it is shared.
  const first = useQuery({
    queryKey: ['home-birds'],
    queryFn: () => get<Paginated<BirdSummary>>(`/birds?pageSize=${PAGE_SIZE}`),
  });
  const [pages, setPages] = useState<Record<number, BirdSummary[]>>({});
  const [orders, setOrders] = useState(() => slotOrders(0));
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const st = useRef({
    angle: 0,
    velocity: 0, // degrees per millisecond, after a fling
    target: null as number | null, // a key step in progress
    dragging: false,
    hovering: false,
    selected: null as number | null,
    lastPointerAngle: 0,
    lastMoveTime: 0,
    startX: 0,
    startY: 0,
    moved: false,
    pressedIndex: null as number | null,
    pressedCore: false,
    inView: false,
    orders: slotOrders(0),
    requested: new Set<number>(),
    preloaded: new Set<string>(),
  });

  const total = first.data?.total ?? 0;
  const fallback = first.isError || (first.isSuccess && total === 0);

  /** The record at a position in the strip, or null while its page is loading. */
  const entryAt = (order: number): Entry | null => {
    if (fallback) return FALLBACK[mod(order, FALLBACK.length)];
    if (!total || !first.data) return null;
    const index = mod(order, total);
    const page = Math.floor(index / PAGE_SIZE);
    const items = page === 0 ? first.data.items : pages[page];
    const bird = items?.[index - page * PAGE_SIZE];
    return bird ? toEntry(bird) : null;
  };

  // Fetch the records just around the ring, a full ring ahead in each direction.
  useEffect(() => {
    if (!total) return;
    const s = st.current;
    const from = Math.min(...orders) - SLOTS;
    const to = Math.max(...orders) + SLOTS;
    for (let order = from; order <= to; order++) {
      const page = Math.floor(mod(order, total) / PAGE_SIZE);
      if (page === 0 || s.requested.has(page)) continue;
      s.requested.add(page);
      queryClient
        .fetchQuery({
          queryKey: ['home-birds', page],
          queryFn: () =>
            get<Paginated<BirdSummary>>(`/birds?pageSize=${PAGE_SIZE}&page=${page + 1}`),
          staleTime: 5 * 60 * 1000,
        })
        .then((data) => setPages((p) => ({ ...p, [page]: data.items })))
        .catch(() => s.requested.delete(page));
    }
  }, [orders, total, queryClient]);

  // Warm the image cache for the photos about to come out of the shadow either way.
  const aheadFrom = Math.min(...orders) - SLOTS;
  const ahead = Array.from({ length: 3 * SLOTS }, (_, n) => entryAt(aheadFrom + n)?.src ?? '').join(
    '|',
  );
  useEffect(() => {
    const s = st.current;
    for (const src of ahead.split('|')) {
      if (!src || s.preloaded.has(src)) continue;
      s.preloaded.add(src);
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    }
  }, [ahead]);

  useEffect(() => {
    const ring = ringRef.current;
    const s = st.current;
    if (!ring) return;
    let frame = 0;
    let previous = 0;

    const tick = (now: number) => {
      const dt = previous ? Math.min(now - previous, 64) : 16;
      previous = now;
      if (!s.dragging) {
        if (Math.abs(s.velocity) > 0.002) {
          s.angle += s.velocity * dt;
          s.velocity *= Math.pow(0.94, dt / 16);
        } else if (s.target !== null) {
          const remaining = s.target - s.angle;
          if (Math.abs(remaining) < 0.05) {
            s.angle = s.target;
            s.target = null;
          } else s.angle += remaining * Math.min(1, dt / 90);
        } else if (!reduced && !s.hovering && s.selected === null) {
          s.angle += AUTO_SPEED * dt;
        }
      }
      ring.style.setProperty('--ring-angle', `${s.angle % 360}deg`);
      const next = slotOrders(s.angle);
      if (!sameOrders(next, s.orders)) {
        s.orders = next;
        setOrders(next);
      }
      frame = s.inView ? requestAnimationFrame(tick) : 0;
    };

    // Only animate while the ring is on screen.
    const observer = new IntersectionObserver(([entry]) => {
      s.inView = entry.isIntersecting;
      if (s.inView && !frame) {
        previous = 0;
        frame = requestAnimationFrame(tick);
      }
    });
    observer.observe(ring);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [reduced]);

  const select = (index: number | null) => {
    st.current.selected = index;
    setSelected(index);
  };

  /** Whether slot `index` is out of the shadow, where it can be picked. */
  const inLight = (index: number) => Math.abs(wrap(st.current.angle + index * STEP)) <= SHADOW_FROM;

  /** Angle of the pointer around the ring's centre, in degrees. */
  const pointerAngle = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as Element;
    // Leave the "View bird" link to the browser, so the click reaches it.
    if (target.closest('a')) return;
    const s = st.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    const item = target.closest<HTMLElement>('[data-index]');
    s.pressedIndex = item ? Number(item.dataset.index) : null;
    s.pressedCore = !!target.closest('.pt-core');
    s.dragging = true;
    s.moved = false;
    s.velocity = 0;
    s.target = null;
    s.startX = e.clientX;
    s.startY = e.clientY;
    s.lastPointerAngle = pointerAngle(e);
    s.lastMoveTime = e.timeStamp;
    setDragging(true);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    if (!s.dragging) return;
    if (!s.moved && Math.hypot(e.clientX - s.startX, e.clientY - s.startY) < TAP_SLOP) return;
    // Spinning the ring lets go of the picked bird.
    if (!s.moved && s.selected !== null) select(null);
    s.moved = true;
    const a = pointerAngle(e);
    const delta = wrap(a - s.lastPointerAngle);
    const dt = Math.max(1, e.timeStamp - s.lastMoveTime);
    s.angle += delta;
    // Smoothed speed, so letting go mid-swipe keeps the ring turning naturally.
    const speed = Math.max(-MAX_FLING, Math.min(MAX_FLING, delta / dt));
    s.velocity = s.velocity * 0.6 + speed * 0.4;
    s.lastPointerAngle = a;
    s.lastMoveTime = e.timeStamp;
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const s = st.current;
    if (!s.dragging) return;
    s.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    if (!s.moved) {
      // A tap stops the ring where it is. Tapping a photo picks it (or unpicks it);
      // tapping the space around the photos clears the choice.
      s.velocity = 0;
      if (cancelled || s.pressedCore) return;
      const i = s.pressedIndex;
      if (i !== null && inLight(i) && entryAt(s.orders[i])) select(s.selected === i ? null : i);
      else select(null);
      return;
    }
    // A pause before letting go means no fling; reduced motion never flings.
    if (reduced || e.timeStamp - s.lastMoveTime > 80) s.velocity = 0;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const s = st.current;
    if (e.key === 'Escape' && s.selected !== null) {
      select(null);
      return;
    }
    // Right and down go on to the next bird, left and up back to the previous one;
    // the bird that comes to the top is picked.
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    s.velocity = 0;
    const from = s.target ?? Math.round(s.angle / STEP) * STEP;
    s.target = from + step * STEP;
    const top = mod(Math.round(-s.target / STEP), SLOTS);
    if (reduced) {
      s.angle = s.target;
      s.target = null;
    }
    select(top);
  };

  const shown = orders.map(entryAt);
  const focus = selected ?? hovered;
  const current = focus === null ? null : shown[focus];
  const count = fallback ? FALLBACK.length : total;

  return (
    <div
      ref={ringRef}
      className={`pt-cluster ${dragging ? 'is-dragging' : ''}`}
      role="group"
      aria-roledescription="carousel"
      aria-label="Birds in the directory. Drag to turn the ring, tap a photo to pick it, or use the arrow keys to step through the birds."
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e)}
      onPointerCancel={(e) => endDrag(e, true)}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') st.current.hovering = true;
      }}
      onPointerLeave={() => {
        st.current.hovering = false;
        setHovered(null);
      }}
      onKeyDown={onKeyDown}
    >
      <div className="pt-track">
        {shown.map((entry, i) => (
          <div
            key={i}
            data-index={i}
            className={`pt-item ${i === selected ? 'is-selected' : ''}`}
            style={{ ['--slot' as string]: `${i * STEP}deg` }}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse' && inLight(i)) setHovered(i);
            }}
            onPointerLeave={() => setHovered((h) => (h === i ? null : h))}
          >
            <motion.div
              className="pt-float"
              initial={{ opacity: 0, scale: 0.7 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, margin: '0px 0px -10% 0px' }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.1 + i * 0.07 }}
            >
              <span className="disc pt-photo">
                {entry && (
                  <>
                    <img className="pt-photo-fill" src={entry.src} alt="" draggable={false} />
                    <img
                      className="pt-photo-img"
                      src={entry.src}
                      alt={entry.alt}
                      draggable={false}
                      onLoad={fitInside}
                    />
                  </>
                )}
              </span>
            </motion.div>
          </div>
        ))}
      </div>
      <motion.div
        className="pt-core"
        initial={{ opacity: 0, scale: 0.5 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.5 }}
      >
        <div className="pt-core-body" aria-live="polite">
          {current ? (
            <div className="pt-core-content" key={`${current.key}-${selected !== null}`}>
              <span className="pt-core-label">{current.name}</span>
              <span className="pt-core-meta">{current.meta}</span>
              {selected !== null && current.to && (
                <Link to={current.to} className="pt-core-link" aria-label={`View ${current.name}`}>
                  View bird <ArrowRight size={13} aria-hidden="true" />
                </Link>
              )}
            </div>
          ) : (
            <div className="pt-core-content" key="idle">
              <Feather className="pt-core-icon" aria-hidden="true" />
              <span className="pt-core-label">
                {count ? `${count} ${fallback ? 'photos' : count === 1 ? 'bird' : 'birds'}` : '…'}
              </span>
              <span className="pt-core-meta">Spin the ring, then tap a bird</span>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { Feather } from 'lucide-react';
import { EASE, useReducedMotion } from '../../lib/motion';

/** Sample photos of common plumages, spaced evenly around a circle. */
const PHOTOS = [
  { file: 'blue-bar.jpg', label: 'Blue bar' },
  { file: 'red-check-pied.jpg', label: 'Red check pied' },
  { file: 'mealy-homer.jpg', label: 'Mealy' },
  { file: 'dark-white-flight.jpg', label: 'White flight' },
  { file: 'white-homer.jpg', label: 'White' },
  { file: 'blue-checker-hen.jpg', label: 'Blue checker' },
  { file: 'blue-grizzle.jpg', label: 'Grizzle' },
  { file: 'black.jpg', label: 'Black' },
];
const COUNT = PHOTOS.length;
const STEP = 360 / COUNT;
/** Idle spin: one turn a minute, in degrees per millisecond. */
const AUTO_SPEED = 360 / 60000;
/** Fastest fling after a drag, in degrees per millisecond. */
const MAX_FLING = 1.2;
/** A press that moves less than this many pixels is a tap, not a drag. */
const TAP_SLOP = 6;

/** Wraps an angle into -180…180 degrees. */
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
/** The photo nearest the top of the ring for a given ring angle. */
const topIndex = (angle: number) => ((Math.round(-angle / STEP) % COUNT) + COUNT) % COUNT;

/**
 * A ring of photos, like a dial. It turns slowly by itself and can be spun by
 * dragging with a mouse, finger or pen, flicked, turned with the arrow keys, or a
 * photo can be tapped to bring it to the top. The photo at the top is outlined and
 * named in the centre. Sizes are fractions of the ring's width (CSS container
 * units), so the circle is identical on every screen and photos never overlap,
 * even when enlarged on hover. Per frame, only one CSS variable is updated.
 */
export default function PhotoRing() {
  const ringRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [dragging, setDragging] = useState(false);
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const st = useRef({
    angle: 0,
    velocity: 0, // degrees per millisecond, after a fling
    target: null as number | null, // a tap or key step in progress
    dragging: false,
    hovering: false,
    lastPointerAngle: 0,
    lastMoveTime: 0,
    startX: 0,
    startY: 0,
    moved: false,
    pressedIndex: null as number | null,
    inView: false,
    active: 0,
  });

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
        } else if (!reduced && !s.hovering) {
          s.angle += AUTO_SPEED * dt;
        }
      }
      ring.style.setProperty('--ring-angle', `${s.angle % 360}deg`);
      const top = topIndex(s.angle);
      if (top !== s.active) {
        s.active = top;
        setActive(top);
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

  /** Turns the ring (smoothly, unless motion is reduced) so photo `index` is at the top. */
  const bringToTop = (index: number) => {
    const s = st.current;
    s.velocity = 0;
    const from = s.target ?? s.angle;
    s.target = from + wrap(-(from + index * STEP));
    if (reduced) {
      s.angle = s.target;
      s.target = null;
    }
  };

  /** Angle of the pointer around the ring's centre, in degrees. */
  const pointerAngle = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const s = st.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    const item = (e.target as Element).closest<HTMLElement>('[data-index]');
    s.pressedIndex = item ? Number(item.dataset.index) : null;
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
      s.velocity = 0;
      if (!cancelled && s.pressedIndex !== null) bringToTop(s.pressedIndex);
      return;
    }
    // A pause before letting go means no fling; reduced motion never flings.
    if (reduced || e.timeStamp - s.lastMoveTime > 80) s.velocity = 0;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? -1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? 1
          : 0;
    if (!step) return;
    e.preventDefault();
    const s = st.current;
    bringToTop((((s.active + step) % COUNT) + COUNT) % COUNT);
  };

  const shown = hovered ?? active;

  return (
    <div
      ref={ringRef}
      className={`pt-cluster ${dragging ? 'is-dragging' : ''}`}
      role="group"
      aria-roledescription="carousel"
      aria-label="Sample photos of pigeon plumages. Drag to turn the ring, tap a photo to bring it to the top, or use the arrow keys."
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
      {PHOTOS.map((p, i) => (
        <div
          key={p.file}
          data-index={i}
          className={`pt-item ${i === active ? 'is-active' : ''}`}
          style={{ ['--slot' as string]: `${i * STEP}deg` }}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setHovered(i);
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
            <span className="disc disc-photo">
              <img
                src={`/sample-photos/${p.file}`}
                alt={`Sample photo: ${p.label.toLowerCase()} pigeon`}
                loading="lazy"
                draggable={false}
              />
            </span>
          </motion.div>
        </div>
      ))}
      <motion.div
        className="pt-core"
        initial={{ opacity: 0, scale: 0.5 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.5 }}
      >
        <Feather className="pt-core-icon" aria-hidden="true" />
        <span className="pt-core-label">{PHOTOS[shown].label}</span>
      </motion.div>
    </div>
  );
}

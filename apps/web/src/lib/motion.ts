import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

/** One easing curve for the whole site keeps the motion feeling consistent. */
export const EASE = [0.22, 0.8, 0.24, 1] as const;

const REDUCED = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** True when the visitor has asked their system for less motion. */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Animates a number from its previous value to `target`. Returns `undefined`
 * until a target is known, so callers can keep showing a placeholder.
 */
export function useCountUp(target: number | undefined, duration = 1100) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState<number | undefined>(undefined);
  // The number currently on screen, so a new target animates on from there.
  const shown = useRef(0);

  useEffect(() => {
    // Reduced motion shows the final number straight away (see the return below).
    if (target === undefined || reduced) return;
    const start = performance.now();
    const origin = shown.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const next = Math.round(origin + (target - origin) * easeOutCubic(t));
      shown.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, reduced]);

  if (target === undefined) return undefined;
  return reduced ? target : (value ?? 0);
}

/**
 * Reveals an element's children with a staggered fade-up the first time it
 * scrolls into view. Content stays visible if JavaScript or the observer is
 * unavailable, because the hidden state is only applied once we can undo it.
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reduced || typeof IntersectionObserver === 'undefined') return;
    el.dataset.reveal = 'pending';
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.reveal = 'in';
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      delete el.dataset.reveal;
    };
  }, [reduced]);

  return ref;
}

/**
 * Remembers which way the active tab moved (+1 right, -1 left) so the new
 * panel can slide in from that side. Updated during render, not in an effect,
 * so the first frame of the new panel already has the right direction.
 */
export function useTabDirection(index: number) {
  const [state, setState] = useState({ index, direction: 0 });
  if (state.index !== index) {
    const next = { index, direction: index > state.index ? 1 : -1 };
    setState(next);
    return next.direction;
  }
  return state.direction;
}

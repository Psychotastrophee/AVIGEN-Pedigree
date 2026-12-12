import { useLayoutEffect, useRef, useState } from 'react';

/**
 * A single underline that slides to whichever sibling tab has the `active`
 * class. Place it as the last child of a tab bar; `activeKey` tells it when
 * the selection changed.
 */
export default function TabIndicator({ activeKey }: { activeKey: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const bar = ref.current?.parentElement;
    if (!bar) return;
    const measure = () => {
      const active = bar.querySelector<HTMLElement>(':scope > .active');
      setBox(active ? { left: active.offsetLeft, width: active.offsetWidth } : null);
    };
    measure();
    // Tab widths change when web fonts finish loading or the window resizes.
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    bar.querySelectorAll(':scope > :not(.tab-indicator)').forEach((t) => observer.observe(t));
    return () => observer.disconnect();
  }, [activeKey]);

  // Only animate after the first placement, so it never slides in from the left edge.
  useLayoutEffect(() => {
    if (box && !animate) {
      const id = requestAnimationFrame(() => setAnimate(true));
      return () => cancelAnimationFrame(id);
    }
  }, [box, animate]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`tab-indicator${animate ? ' animate' : ''}`}
      style={box ? { width: box.width, transform: `translateX(${box.left}px)` } : { opacity: 0 }}
    />
  );
}

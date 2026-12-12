import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

/**
 * Light/dark theme. Visitors start on their system setting; choosing a theme in
 * the header stores it. index.html applies the same rule before the first paint
 * so the page never flashes the wrong colours.
 */
export type ThemePreference = 'light' | 'dark' | 'system';
export type Theme = 'light' | 'dark';

const KEY = 'avigen-theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

let preference: ThemePreference = readPreference();
const resolve = (p: ThemePreference): Theme =>
  p === 'system' ? (media().matches ? 'dark' : 'light') : p;
let snapshot = { preference, theme: resolve(preference) };

function apply() {
  snapshot = { preference, theme: resolve(preference) };
  const root = document.documentElement;
  root.dataset.theme = snapshot.theme;
  root.style.colorScheme = snapshot.theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', snapshot.theme === 'dark' ? '#121211' : '#f6f5f1');
  listeners.forEach((l) => l());
}

media().addEventListener('change', () => {
  if (preference === 'system') apply();
});
// Keep several open tabs in step.
window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    preference = readPreference();
    apply();
  }
});
apply();

export function setThemePreference(next: ThemePreference) {
  preference = next;
  try {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // Private browsing can block storage; the choice still applies to this page.
  }
  apply();
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => unknown;
};

/**
 * Switches theme with an animation: a circle of the new theme grows from `origin`
 * (the toggle) where the browser supports view transitions, otherwise the colours
 * cross-fade. People who ask for reduced motion get an instant switch.
 */
export function switchTheme(next: Theme, origin?: { x: number; y: number }) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as ViewTransitionDocument;
  const root = document.documentElement;
  if (reduce) return setThemePreference(next);
  if (doc.startViewTransition) {
    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? 0;
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.style.setProperty('--theme-x', `${x}px`);
    root.style.setProperty('--theme-y', `${y}px`);
    root.style.setProperty('--theme-r', `${r}px`);
    // flushSync makes React repaint the toggle icon inside the captured "new" frame.
    doc.startViewTransition(() => flushSync(() => setThemePreference(next)));
    return;
  }
  root.classList.add('theme-fading');
  setThemePreference(next);
  window.setTimeout(() => root.classList.remove('theme-fading'), 500);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useTheme() {
  const state = useSyncExternalStore(subscribe, () => snapshot);
  return {
    ...state,
    setPreference: setThemePreference,
    toggle: (origin?: { x: number; y: number }) =>
      switchTheme(state.theme === 'dark' ? 'light' : 'dark', origin),
  };
}

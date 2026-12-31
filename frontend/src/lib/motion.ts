import { useEffect, useState, useSyncExternalStore } from 'react';
import { useUiStore } from '../stores/ui';

// Motion's shared facts (task 4.19, D-44, DESIGN.md §7). Every quiet moment is CSS on the tokens in index.css, and the
// rule at the end of that file stops it under reduced motion. CSS can't reach an animation started from script, so
// that code asks the reduced-motion question itself: play() and leave() in lib/play.ts, and the Loot Drop opening
// (features/lootdrop/LootDropOpening.tsx). They load later; this module is part of the feed's first JavaScript, so
// it holds only what the feed itself needs (task 4.28, design.md §6).
//
// - MOTION and EASE: the duration and easing tokens, for script, which takes numbers and curves, not var().
//   motion.test.ts reads index.css and fails when the two drift apart.
// - prefersReducedMotion() for an event handler; useReducedMotion() for rendering.
// - markArriving() and useArriving(): an entry that was just saved, restored or filed rises in once; an entry loaded
//   from the server never does.

/** The duration tokens (`--duration-*` in index.css), in milliseconds. `moment` is for the two signature moments. */
export const MOTION = {
  quick: 150,
  base: 200,
  panel: 250,
  moment: 700,
} as const;

/** The easing tokens (`--ease-*`): out for arriving, in for leaving, inOut for something travelling in view. */
export const EASE = {
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  in: 'cubic-bezier(0.4, 0, 1, 1)',
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
} as const;

export type Duration = keyof typeof MOTION;
export type Easing = keyof typeof EASE;

const REDUCE = '(prefers-reduced-motion: reduce)';

/** Whether the phone asks for reduced motion, read now: right for an event handler, so a change applies at once. */
export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCE).matches;
}

function subscribe(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(REDUCE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether the phone asks for reduced motion, as state: the component re-renders when the setting changes. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

/**
 * Marks entries that should rise in the next time they are drawn: one just saved, restored or filed by a photo dump
 * (DESIGN.md §7). Call it when the server has answered, before the cache shows the entry.
 */
export function markArriving(...ids: string[]): void {
  useUiStore.getState().markArriving(ids);
}

/**
 * Whether this entry arrives now and should rise in (`animate-rise-in`), read once, when it is first drawn. The mark
 * is then cleared, so it rises once: an entry already on screen, or drawn again later on another screen, doesn't.
 * Under reduced motion the CSS rule makes the rise end at once, so the entry just appears.
 */
export function useArriving(id: string): boolean {
  const marked = useUiStore((s) => s.arriving.includes(id));
  const [arriving] = useState(marked);
  useEffect(() => {
    if (marked) useUiStore.getState().clearArriving(id);
  }, [marked, id]);
  return arriving;
}

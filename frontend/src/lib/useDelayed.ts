import { useEffect, useState } from 'react';
import { useReducedMotion } from './motion';

/**
 * False for the first `ms` milliseconds, then true. A list shows its rows' shapes only after 300 ms (DESIGN.md §7),
 * so a fast answer never flashes a skeleton for a frame before the real thing.
 */
export function useDelayed(ms = 300): boolean {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setPassed(true), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return passed;
}

/** What a screen needs to draw its outline and end it: see useOutline. */
export interface Outline {
  /** Draw the rows' shapes now: the screen is loading and 300 ms have passed. */
  show: boolean;
  /** Classes for the content that replaces the outline: a quick fade, or nothing. */
  reveal: string;
}

/**
 * The outline of a loading screen and the fade that ends it (task 4.25, REVIEW.md #34, MO-11, DESIGN.md §7 "Outlines
 * turn into content"). For the first 300 ms of a load nothing is drawn (useDelayed's rule), so a quick answer simply
 * appears. Once the outline has been drawn, the content that replaces it fades in over `--duration-quick` (opacity
 * only, so nothing moves and nothing shifts). Under reduced motion it is swapped at once. Each new load (another Era
 * opened on the same page) waits its own 300 ms.
 */
export function useOutline(loading: boolean, ms = 300): Outline {
  const reduced = useReducedMotion();
  // TODO(human) PRACTICE: Write the state behind useOutline: whether the outline was drawn during this load. It turns
  //   true 300 ms into a load, stays true after the load ends (so the content knows to fade in), and goes back to
  //   false when another load starts, without a frame where the old value shows the new load's outline early.
  // Hint: a timer belongs in an effect that clears it (the load may end first). Resetting on a new load can't wait for
  //   an effect, which runs after paint: React's "storing information from previous renders" pattern keeps the last
  //   `loading` in state and calls the setter during render when it changes, and React re-renders before painting.
  // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
  const [drawn, setDrawn] = useState(false);
  const [wasLoading, setWasLoading] = useState(loading);
  if (loading !== wasLoading) {
    setWasLoading(loading);
    if (loading) setDrawn(false);
  }
  useEffect(() => {
    if (!loading) return;
    const id = setTimeout(() => setDrawn(true), ms);
    return () => clearTimeout(id);
  }, [loading, ms]);
  // └── END ANSWER ▲ ──
  return {
    show: loading && drawn,
    reveal: !loading && drawn && !reduced ? 'animate-fade-in' : '',
  };
}

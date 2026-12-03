import { useEffect, useState, useSyncExternalStore } from 'react';
import { useUiStore } from '../stores/ui';

// Motion from JavaScript (task 4.19, D-44, DESIGN.md §7). Every quiet moment is CSS on the tokens in index.css, and
// the rule at the end of that file stops it under reduced motion. CSS can't reach an animation started from script,
// so this module is the only code that starts one: it asks the reduced-motion question itself, in one place.
//
// - MOTION and EASE: the duration and easing tokens, for the Web Animations API, which takes numbers and curves, not
//   var(). motion.test.ts reads index.css and fails when the two drift apart.
// - prefersReducedMotion() for an event handler; useReducedMotion() for rendering.
// - play(): element.animate on the tokens. Under reduced motion it plays nothing, or at most a quick fade.
// - leave(): a row fades, its gap closes, then the cache drops it. Under reduced motion it goes at once.
// - markArriving() and useArriving(): an entry that was just saved, restored or filed rises in once; an entry loaded
//   from the server never does.
//
// Nothing here waits for an animation before it saves or navigates, and nothing blocks the pointer: every animation
// is returned so it can be finished or cancelled, and a tap during one acts at once (DESIGN.md §7, the budget).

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

export interface Timing {
  duration: Duration;
  easing: Easing;
  delay?: Duration;
  /** `forwards` keeps the last frame after it ends, for an element that is about to go. */
  fill?: FillMode;
  /**
   * Under reduced motion, `none` (the default) plays nothing, so the element simply is in its final state; `fade`
   * keeps the opacity frames only, over `quick` at most and with no delay. DESIGN.md §7 keeps that fade for the two
   * signature moments' words alone.
   */
  reduced?: 'none' | 'fade';
}

/** What a keyframe may keep under reduced motion: opacity, and the keys that say when and how, not what moves. */
const STILL = new Set(['opacity', 'offset', 'easing', 'composite']);

/**
 * The keyframes with everything that moves taken out, or null when no opacity is left to fade. An allow-list, not
 * a list of what moves: transform, translate, scale, rotate, a motion path, top, height... a property nobody thought
 * of is dropped too.
 */
export function stillFrames(keyframes: readonly Keyframe[]): Keyframe[] | null {
  const kept = keyframes.map(
    (frame) =>
      Object.fromEntries(Object.entries(frame).filter(([key]) => STILL.has(key))) as Keyframe,
  );
  return kept.some((frame) => 'opacity' in frame) ? kept : null;
}

/**
 * element.animate with the tokens. Returns the Animation, to await its `finished`, `finish()` it when the user taps
 * or `cancel()` it; or null when nothing plays: reduced motion (see `reduced`), or a browser without the Web
 * Animations API (jsdom in tests). Either way the element must already be styled in its final state, so skipping the
 * motion leaves it right.
 */
export function play(
  element: Element,
  keyframes: readonly Keyframe[],
  timing: Timing,
): Animation | null {
  if (typeof element.animate !== 'function') return null;
  const fill = timing.fill ?? 'none';
  if (!prefersReducedMotion()) {
    return element.animate([...keyframes], {
      duration: MOTION[timing.duration],
      easing: EASE[timing.easing],
      delay: timing.delay ? MOTION[timing.delay] : 0,
      fill,
    });
  }
  const frames = timing.reduced === 'fade' ? stillFrames(keyframes) : null;
  if (!frames) return null;
  return element.animate(frames, {
    duration: Math.min(MOTION[timing.duration], MOTION.quick),
    easing: EASE[timing.easing],
    fill,
  });
}

/**
 * The frames that close the room `element` takes in its list: its height, its padding and border, and the gap
 * between it and its neighbour (its parent's `row-gap`), taken by a negative margin, so nothing below jumps when it
 * is finally removed.
 */
function closeGap(element: HTMLElement): Keyframe[] {
  const style = getComputedStyle(element);
  const parent = element.parentElement;
  const gap = (parent && Number.parseFloat(getComputedStyle(parent).rowGap)) || 0;
  // The gap below it closes, or the one above it when it is the last in the list.
  const side = element.nextElementSibling ? 'marginBottom' : 'marginTop';
  const margin = Number.parseFloat(style[side]) || 0;
  return [
    {
      height: `${element.offsetHeight}px`,
      paddingTop: style.paddingTop,
      paddingBottom: style.paddingBottom,
      borderTopWidth: style.borderTopWidth,
      borderBottomWidth: style.borderBottomWidth,
      [side]: `${margin}px`,
    },
    {
      height: '0px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
      [side]: `${margin - gap}px`,
    },
  ];
}

/**
 * Takes a row or an entry out of its list (DESIGN.md §7, "An entry or row leaves"): it fades (`quick`, ease-in),
 * its gap closes (`base`, ease-in-out), then `commit` runs, which drops it from the cache, so React removes an element
 * that already takes no room. Under reduced motion, or without the Web Animations API, `commit` runs at once.
 *
 * Send the request before calling this, never from `commit`: the server must not wait for an animation. `commit`
 * runs exactly once, even when an animation is cancelled. The leaving element is made inert at once, so a tap or a
 * key meant for what is under it never lands on something already going; move focus out of it first.
 */
export async function leave(element: HTMLElement | null, commit: () => void): Promise<void> {
  if (!element || typeof element.animate !== 'function' || prefersReducedMotion()) {
    commit();
    return;
  }
  element.inert = true;
  try {
    await element.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: MOTION.quick,
      easing: EASE.in,
      fill: 'forwards',
    }).finished;
    element.style.overflow = 'hidden';
    await element.animate(closeGap(element), {
      duration: MOTION.base,
      easing: EASE.inOut,
      fill: 'forwards',
    }).finished;
  } catch {
    // Cancelled (the element left the page some other way): the user's action still stands.
  } finally {
    commit();
  }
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

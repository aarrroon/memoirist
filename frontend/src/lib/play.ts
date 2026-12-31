import { EASE, MOTION, prefersReducedMotion, type Duration, type Easing } from './motion';

// Animations started from script with the Web Animations API (task 4.19, D-44, DESIGN.md §7). They sat in motion.ts
// until task 4.28. Only code that loads later starts one (the delete question, Recently deleted, the sealing moment),
// and a bundler places whole modules, so inside motion.ts, which the feed needs, they were part of the feed's first
// JavaScript (design.md §6). Here they load with the code that uses them.
//
// - play(): element.animate on the tokens. Under reduced motion it plays nothing, or at most a quick fade.
// - leave(): a row fades, its gap closes, then the cache drops it. Under reduced motion it goes at once.
//
// The one other place that starts motion from script is the Loot Drop opening, built with Motion
// (features/lootdrop/LootDropOpening.tsx, task 4.28); it asks prefersReducedMotion() too.
//
// Nothing here waits for an animation before it saves or navigates, and nothing blocks the pointer: every animation
// is returned so it can be finished or cancelled, and a tap during one acts at once (DESIGN.md §7, the budget).

/**
 * How long the light travels in both signature moments, in milliseconds (task 4.28, DESIGN.md §7): twice `base`, so it
 * follows the token and stays inside `moment`. Not a token of its own: nothing else may last this long.
 */
export const TRAVEL = MOTION.base * 2;

export interface Timing {
  /** A token, or `travel` for the light in a signature moment. */
  duration: Duration | 'travel';
  easing: Easing;
  delay?: Duration;
  /** `forwards` keeps the last frame after it ends, for an element that is about to go; `backwards` shows the first
   *  frame during the delay. */
  fill?: FillMode;
  /**
   * Under reduced motion, `none` (the default) plays nothing, so the element simply is in its final state; `fade`
   * keeps the opacity frames only, over `quick` at most and with no delay. DESIGN.md §7 keeps that fade for the two
   * signature moments alone.
   */
  reduced?: 'none' | 'fade';
  /** `add` puts it on top of an animation the element may already have, in place of replacing it (task 4.28). */
  composite?: CompositeOperation;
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
  const duration = timing.duration === 'travel' ? TRAVEL : MOTION[timing.duration];
  if (!prefersReducedMotion()) {
    return element.animate([...keyframes], {
      duration,
      easing: EASE[timing.easing],
      delay: timing.delay ? MOTION[timing.delay] : 0,
      fill,
      composite: timing.composite,
    });
  }
  const frames = timing.reduced === 'fade' ? stillFrames(keyframes) : null;
  if (!frames) return null;
  return element.animate(frames, {
    duration: Math.min(duration, MOTION.quick),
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

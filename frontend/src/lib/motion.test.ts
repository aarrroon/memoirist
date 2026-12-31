import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import css from '../index.css?raw';
import { useUiStore } from '../stores/ui';
import {
  EASE,
  markArriving,
  MOTION,
  prefersReducedMotion,
  useArriving,
  useReducedMotion,
} from './motion';
import { leave, play, stillFrames, TRAVEL } from './play';

// The motion modules, motion.ts and play.ts (task 4.19, D-44; two files since task 4.28). Their
// numbers must be index.css's tokens, and under reduced motion nothing they start may move (DESIGN.md §7). jsdom has
// neither matchMedia nor the Web Animations API, so each test hands in the ones it needs.

// ── The phone's setting, as a media query the test controls ─────────────────────────────────────────────────────

const realMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
let reduce = false;
const listeners = new Set<() => void>();

/** Sets prefers-reduced-motion as a phone would, telling every listener, as the browser does. */
function setReducedMotion(value: boolean) {
  reduce = value;
  listeners.forEach((listener) => listener());
}

/** src/test/setup.ts defines matchMedia as read-only, so it is redefined rather than assigned. */
function defineMatchMedia(value: unknown) {
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value });
}

beforeEach(() => {
  reduce = false;
  defineMatchMedia(
    (query: string) =>
      ({
        get matches() {
          return query === '(prefers-reduced-motion: reduce)' && reduce;
        },
        media: query,
        onchange: null,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  );
});

afterEach(() => {
  if (realMatchMedia) Object.defineProperty(window, 'matchMedia', realMatchMedia);
  listeners.clear();
  useUiStore.setState({ arriving: [] });
});

// ── An element that records what it was asked to animate ────────────────────────────────────────────────────────

interface Call {
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
}

/** A <div> whose animate() records each call and returns an animation that finishes at once (or is cancelled). */
function animatable(outcome: 'finish' | 'cancel' = 'finish') {
  const element = document.createElement('div');
  const calls: Call[] = [];
  element.animate = vi.fn((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    calls.push({ keyframes, options });
    const finished =
      outcome === 'finish'
        ? Promise.resolve()
        : Promise.reject(new DOMException('The user aborted a request.', 'AbortError'));
    return { finished, cancel: vi.fn(), finish: vi.fn() } as unknown as Animation;
  });
  return { element, calls };
}

const RISE: Keyframe[] = [
  { opacity: 0, transform: 'translateY(8px)' },
  { opacity: 1, transform: 'none' },
];

/** Every property name the calls animated, keyframe metadata (offset, easing, composite) left out. */
const animatedProperties = (calls: readonly Call[]) =>
  new Set(
    calls.flatMap((call) =>
      call.keyframes.flatMap((frame) =>
        Object.keys(frame).filter((key) => !['offset', 'easing', 'composite'].includes(key)),
      ),
    ),
  );

// ── The tokens ──────────────────────────────────────────────────────────────────────────────────────────────────────

describe('the tokens', () => {
  test('MOTION holds index.css’s four durations, in milliseconds', () => {
    const declared = Object.fromEntries(
      [...css.matchAll(/--duration-(\w+):\s*(\d+)ms;/g)].map(
        ([, name = '', ms]) => [name, Number(ms)] as const,
      ),
    );
    expect(declared).toEqual(MOTION);
    expect(MOTION).toEqual({ quick: 150, base: 200, panel: 250, moment: 700 });
  });

  test('EASE holds index.css’s three curves', () => {
    const camel = (name: string) =>
      name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());
    const declared = Object.fromEntries(
      [...css.matchAll(/--ease-([\w-]+):\s*(cubic-bezier\([^)]*\));/g)].map(
        ([, name = '', curve]) => [camel(name), curve],
      ),
    );
    expect(declared).toEqual(EASE);
  });
});

// ── Reduced motion ──────────────────────────────────────────────────────────────────────────────────────────────────

describe('prefersReducedMotion and useReducedMotion', () => {
  test('read the media query now, and re-render when the phone’s setting changes', () => {
    expect(prefersReducedMotion()).toBe(false);
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);

    act(() => setReducedMotion(true));
    expect(prefersReducedMotion()).toBe(true);
    expect(result.current).toBe(true);

    act(() => setReducedMotion(false));
    expect(result.current).toBe(false);
  });

  test('a browser without matchMedia counts as no preference', () => {
    // Removing what every real browser has, as jsdom does.
    defineMatchMedia(undefined);
    expect(prefersReducedMotion()).toBe(false);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(false);
  });
});

describe('under reduced motion nothing moves', () => {
  // TODO(human) PRACTICE: Prove that reduced motion removes movement. With the phone set to reduce motion
  // (setReducedMotion(true)), play() a rise-in (RISE: opacity and transform) on an `animatable()` element and check
  // that no transform reaches element.animate, whether the caller asked for no motion (the default) or for a fade.
  // Then call leave() with a commit spy and check it committed at once, before any animation and before the promise
  // was awaited.
  // Hint: animatable() records each element.animate call; animatedProperties(calls) lists what they moved. "At once"
  //       means synchronously: check the spy right after calling leave(), without awaiting it. Then delete the
  //       prefersReducedMotion() check in play() or leave() and watch this test go red (CLAUDE.md, done step 4).
  // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
  test('play() passes no transform to element.animate, and leave() commits at once', async () => {
    setReducedMotion(true);

    const still = animatable();
    expect(play(still.element, RISE, { duration: 'base', easing: 'out' })).toBeNull();
    expect(still.calls).toEqual([]);

    const fading = animatable();
    play(fading.element, RISE, {
      duration: 'base',
      easing: 'out',
      delay: 'quick',
      reduced: 'fade',
    });
    expect(fading.calls).toHaveLength(1);
    expect([...animatedProperties(fading.calls)]).toEqual(['opacity']);
    expect(fading.calls[0]?.options.duration).toBe(MOTION.quick);
    expect(fading.calls[0]?.options.delay ?? 0).toBe(0);

    const row = animatable();
    const commit = vi.fn();
    const done = leave(row.element, commit);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(row.calls).toEqual([]);
    await done;
    expect(commit).toHaveBeenCalledTimes(1);
  });
  // └── END ANSWER ▲ ──

  test('a fade asked for under reduced motion is never longer than quick, and has nothing to fade without opacity', () => {
    setReducedMotion(true);
    const { element, calls } = animatable();
    play(element, RISE, { duration: 'moment', easing: 'out', reduced: 'fade' });
    expect(calls[0]?.options.duration).toBe(MOTION.quick);

    const slide = animatable();
    const moved = play(slide.element, [{ transform: 'translateY(100%)' }, { transform: 'none' }], {
      duration: 'panel',
      easing: 'out',
      reduced: 'fade',
    });
    expect(moved).toBeNull();
    expect(slide.calls).toEqual([]);
  });
});

describe('stillFrames', () => {
  test('keeps opacity and the keyframe keys that say when and how; drops everything else', () => {
    expect(
      stillFrames([
        { opacity: 0, transform: 'scale(0.9)', offset: 0, easing: 'linear' },
        { opacity: 0.5, translate: '0 4px', top: '2px', height: '10px', offset: 0.4 },
        { opacity: 1, rotate: '3deg', composite: 'add' },
      ]),
    ).toEqual([
      { opacity: 0, offset: 0, easing: 'linear' },
      { opacity: 0.5, offset: 0.4 },
      { opacity: 1, composite: 'add' },
    ]);
  });

  test('is null when nothing but movement was asked for', () => {
    expect(stillFrames([{ transform: 'none' }, { offsetDistance: '100%' }])).toBeNull();
  });
});

// ── play() ──────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('play', () => {
  test('animates with the tokens: the duration and delay in milliseconds and the easing as a curve', () => {
    const { element, calls } = animatable();
    const animation = play(element, RISE, { duration: 'base', easing: 'out', delay: 'quick' });
    expect(animation).not.toBeNull();
    expect(calls).toEqual([
      { keyframes: RISE, options: { duration: 200, easing: EASE.out, delay: 150, fill: 'none' } },
    ]);
  });

  test('keeps the last frame when asked, for something that is about to go', () => {
    const { element, calls } = animatable();
    play(element, [{ opacity: 1 }, { opacity: 0 }], {
      duration: 'quick',
      easing: 'in',
      fill: 'forwards',
    });
    expect(calls[0]?.options).toMatchObject({ duration: 150, easing: EASE.in, fill: 'forwards' });
  });

  test('`travel` is twice base, and stays within a signature moment (task 4.28)', () => {
    const { element, calls } = animatable();
    play(element, RISE, { duration: 'travel', easing: 'inOut', delay: 'quick', fill: 'backwards' });
    expect(calls[0]?.options).toEqual({
      duration: 2 * MOTION.base,
      easing: EASE.inOut,
      delay: MOTION.quick,
      fill: 'backwards',
    });
    expect(TRAVEL).toBeLessThan(MOTION.moment);
  });

  test('plays nothing where the browser has no Web Animations API, leaving the element as it is styled', () => {
    expect(
      play(document.createElement('div'), RISE, { duration: 'base', easing: 'out' }),
    ).toBeNull();
  });
});

// ── leave() ─────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('leave', () => {
  test('fades, then closes the gap, then commits, once; the row can’t be tapped while it goes', async () => {
    const list = document.createElement('ul');
    const { element: row, calls } = animatable();
    list.append(row, document.createElement('li'));
    const commit = vi.fn();

    const done = leave(row, commit);
    expect(row.inert).toBe(true);
    expect(commit).not.toHaveBeenCalled();
    await done;

    expect(commit).toHaveBeenCalledTimes(1);
    expect(calls.map((call) => call.options)).toEqual([
      { duration: MOTION.quick, easing: EASE.in, fill: 'forwards' },
      { duration: MOTION.base, easing: EASE.inOut, fill: 'forwards' },
    ]);
    expect(calls[0]?.keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    // The second closes its height and the gap below it (it has a next sibling), to nothing.
    expect(calls[1]?.keyframes.at(-1)).toMatchObject({ height: '0px', paddingTop: '0px' });
    expect(calls[1]?.keyframes.at(-1)).toHaveProperty('marginBottom');
  });

  test('the last row in a list closes the gap above it', async () => {
    const list = document.createElement('ul');
    const { element: row, calls } = animatable();
    list.append(document.createElement('li'), row);
    await leave(row, () => undefined);
    expect(calls[1]?.keyframes.at(-1)).toHaveProperty('marginTop');
    expect(calls[1]?.keyframes.at(-1)).not.toHaveProperty('marginBottom');
  });

  test('still commits when the animation is cancelled, because the user’s action stands', async () => {
    const { element } = animatable('cancel');
    const commit = vi.fn();
    await leave(element, commit);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  test('commits at once when there is no element, or no Web Animations API', async () => {
    const commit = vi.fn();
    await leave(null, commit);
    await leave(document.createElement('div'), commit);
    expect(commit).toHaveBeenCalledTimes(2);
  });
});

// ── An entry arriving ───────────────────────────────────────────────────────────────────────────────────────────────

describe('markArriving and useArriving', () => {
  test('a marked entry arrives once, when it is first drawn; drawn again, it doesn’t', () => {
    markArriving('saved', 'filed');
    const first = renderHook(() => useArriving('saved'));
    expect(first.result.current).toBe(true);
    // The mark is spent, but the entry already on screen keeps its answer: its rise-in isn't cut short.
    first.rerender();
    expect(first.result.current).toBe(true);
    expect(useUiStore.getState().arriving).toEqual(['filed']);

    expect(renderHook(() => useArriving('saved')).result.current).toBe(false);
  });

  test('an entry loaded from the server never rises', () => {
    expect(renderHook(() => useArriving('loaded')).result.current).toBe(false);
  });

  test('a mark made while the entry is already on screen doesn’t make it rise, and is cleared', () => {
    const shown = renderHook(() => useArriving('shown'));
    act(() => markArriving('shown'));
    expect(shown.result.current).toBe(false);
    expect(useUiStore.getState().arriving).toEqual([]);
  });

  test('marking the same entry twice keeps one mark', () => {
    markArriving('a');
    markArriving('a', 'b');
    expect(useUiStore.getState().arriving).toEqual(['a', 'b']);
  });
});

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useOutline } from './useDelayed';

// useOutline (task 4.25, REVIEW.md #34, MO-11, DESIGN.md §7 "Outlines turn into content"): nothing for the first
// 300 ms of a load; after that the outline; and the content that replaces a drawn outline fades in (`quick`, opacity
// only). A quick answer simply appears, and under reduced motion the outline is swapped at once. Fake timers stand in
// for the 300 ms; the phone's setting is a media query the test controls (as motion.test.ts does).

const realMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
let reduce = false;

beforeEach(() => {
  vi.useFakeTimers();
  reduce = false;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) =>
      ({
        matches: query === '(prefers-reduced-motion: reduce)' && reduce,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  });
});

afterEach(() => {
  vi.useRealTimers();
  if (realMatchMedia) Object.defineProperty(window, 'matchMedia', realMatchMedia);
});

/** Renders the hook for a load that is still going; `finish()` ends it, `start()` begins another. */
function load() {
  const hook = renderHook(({ loading }) => useOutline(loading), {
    initialProps: { loading: true },
  });
  return {
    current: () => hook.result.current,
    wait: (ms: number) => act(() => vi.advanceTimersByTime(ms)),
    finish: () => hook.rerender({ loading: false }),
    start: () => hook.rerender({ loading: true }),
  };
}

describe('useOutline', () => {
  test('draws nothing for the first 300 ms, then the outline', async () => {
    const screen = load();
    expect(screen.current()).toEqual({ show: false, reveal: '' });
    await screen.wait(299);
    expect(screen.current().show).toBe(false);
    await screen.wait(1);
    expect(screen.current()).toEqual({ show: true, reveal: '' });
  });

  test('the content fades in only when the outline was shown', async () => {
    const screen = load();
    await screen.wait(300);
    screen.finish();
    expect(screen.current()).toEqual({ show: false, reveal: 'animate-fade-in' });
  });

  test('a quick answer simply appears: no outline, no fade, even after the 300 ms would have passed', async () => {
    const screen = load();
    await screen.wait(120);
    screen.finish();
    expect(screen.current()).toEqual({ show: false, reveal: '' });
    // The timer was cleared with the load: nothing changes later.
    await screen.wait(1000);
    expect(screen.current()).toEqual({ show: false, reveal: '' });
  });

  test('under reduced motion the outline is swapped at once: no fade', async () => {
    reduce = true;
    const screen = load();
    await screen.wait(300);
    expect(screen.current().show).toBe(true);
    screen.finish();
    expect(screen.current()).toEqual({ show: false, reveal: '' });
  });

  test('another load (the next Era on the same page) waits its own 300 ms, with no outline left over', async () => {
    const screen = load();
    await screen.wait(300);
    screen.finish();
    expect(screen.current().reveal).toBe('animate-fade-in');

    screen.start();
    // In the very render that starts the load, not one frame later.
    expect(screen.current()).toEqual({ show: false, reveal: '' });
    await screen.wait(299);
    expect(screen.current().show).toBe(false);
    await screen.wait(1);
    expect(screen.current().show).toBe(true);
  });
});

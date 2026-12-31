import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { EASE } from '../../lib/motion';
import { sealedEntry } from '../../test/msw/feed';
import { SealedCard } from '../feed/SealedCard';
import { drawingFrames, playSealing } from './sealing';

// The sealing moment (task 4.28, MO-14, DESIGN.md §7) on a real sealed card. jsdom has no Web Animations API, so a
// double writes down what each part is asked to play; e2e/moments.spec.ts watches it in a browser.

const NOW = new Date('2026-11-24T12:47:00Z');
let calls: { part: string; keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] = [];

beforeEach(() => {
  calls = [];
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const part = this.getAttribute('href')?.split('#')[1] ?? this.tagName.toLowerCase();
      calls.push({ part, keyframes, options });
      return {} as Animation;
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
});

/** A card sealed for a year, written `written`: today, or some days ago (a backdated memory). */
function card(written: string) {
  const { container } = render(
    <MemoryRouter>
      <SealedCard
        entry={sealedEntry('s', written, '2027-11-23T22:00:00Z')}
        zone="Australia/Melbourne"
        now={NOW}
      />
    </MemoryRouter>,
  );
  return container;
}

describe('playSealing', () => {
  test('fades the card in, then draws the trail with the light, 550 ms in all', () => {
    playSealing(card('2026-05-24'));
    const travel = { duration: 400, delay: 150, easing: EASE.inOut, fill: 'backwards' };
    expect(calls.map(({ part, options }) => [part, options])).toEqual([
      ['div', { duration: 200, delay: 0, easing: EASE.out, fill: 'backwards' }],
      ['trail', travel],
      ['path', travel],
      ['front', travel],
    ]);
    // The card only fades: its size and place never change.
    expect(calls[0]?.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    // Each part ends as the card draws it, so nothing jumps when the animation goes.
    expect(calls[1]?.keyframes.at(-1)).toEqual({
      clipPath: 'inset(-0.25rem 0.00% -0.25rem -0.25rem)',
    });
    expect(calls[2]?.keyframes.at(-1)).toEqual(calls[1]?.keyframes.at(-1));
    expect(calls[3]?.keyframes.at(-1)).toEqual({ transform: 'translate(0px, 0px)' });
  });

  test('sealed on the day it was written, the light waits at the star while the trail draws', () => {
    playSealing(card('2026-11-24'));
    expect(calls.map(({ part }) => part)).toEqual(['div', 'trail', 'front']);
    expect(new Set(calls[2]?.keyframes.map(({ transform }) => transform))).toEqual(
      new Set(['translate(0px, 0px)']),
    );
  });

  test('under reduced motion only the card’s opacity changes, over 150 ms', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: query.includes('reduce') }) as MediaQueryList,
    );
    playSealing(card('2026-05-24'));
    expect(calls).toEqual([
      {
        part: 'div',
        keyframes: [{ opacity: 0 }, { opacity: 1 }],
        options: { duration: 150, easing: EASE.out, fill: 'backwards' },
      },
    ]);
  });

  test('without a sealed card it plays nothing', () => {
    playSealing(null);
    playSealing(document.createElement('div'));
    expect(calls).toEqual([]);
  });
});

test('drawingFrames: the light never passes its place, and never turns back', () => {
  const end = { x: 120, y: 50 };
  const xs = drawingFrames(end).front.map(({ transform }) =>
    Number(/translate\((-?[\d.]+)px/.exec(String(transform))?.[1]),
  );
  expect(xs[0]).toBe(44 - 120);
  expect(xs).toEqual([...xs].sort((a, b) => a - b));
  expect(xs.at(-1)).toBe(0);
});

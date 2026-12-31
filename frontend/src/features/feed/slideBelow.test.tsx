import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// What slides when a Loot Drop opens in the feed (task 4.28, DESIGN.md §7). jsdom has no layout, no Web Animations API
// and no IntersectionObserver, so the test gives all three; e2e/moments.spec.ts checks the same in a real browser,
// frame by frame, with the layout shift.

interface Played {
  on: string;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
}

const played: Played[] = [];
let reduce = false;
let report: (target: Element, isIntersecting: boolean) => void;
const realAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');

const tall = (id: string, height: number) => {
  const element = document.getElementById(id)!;
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  return element;
};

beforeEach(() => {
  played.length = 0;
  reduce = false;
  vi.resetModules();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (records: { target: Element; isIntersecting: boolean }[]) => void) {
        report = (target, isIntersecting) => tell([{ target, isIntersecting }]);
      }
      observe() {}
      unobserve() {}
    },
  );
  vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
      played.push({ on: this.id, frames, options });
      return {} as Animation;
    },
  });
  render(
    <>
      <header id="bar" />
      <main id="main">
        <section>
          <div id="row" />
          <section id="week">
            <article id="before" />
            <article id="article">
              <p id="day" />
              <div>
                <div id="card" />
                <div id="entry" />
              </div>
            </article>
            <hr id="line" />
            <article id="after" />
          </section>
          <section id="earlier" />
        </section>
      </main>
      <nav id="tabs" />
    </>,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (realAnimate) Object.defineProperty(Element.prototype, 'animate', realAnimate);
  else delete (Element.prototype as Partial<Element>).animate;
});

async function opens({ entry = 540, shown = true }: { entry?: number; shown?: boolean } = {}) {
  const { follow, slideBelow } = await import('./slideBelow');
  const article = document.getElementById('article')!;
  const stop = follow(article);
  report(article, true);
  if (!shown) report(article, false);
  // The feed stops following as the card opens, and the last answer must still stand.
  stop();
  return slideBelow(article, tall('card', 112), tall('entry', entry));
}

describe('a Loot Drop that opens in the feed', () => {
  test('uncovers its entry while everything after it, and nothing else, slides from its old place', async () => {
    await opens();
    expect(played.map(({ on }) => on)).toEqual(['entry', 'line', 'after', 'earlier']);
    const [entry, ...below] = played;
    // The sides stay open: a photo runs past them on a phone.
    expect(entry?.frames).toEqual([
      { clipPath: 'inset(0px -100vw 428px -100vw)' },
      { clipPath: 'inset(0px -100vw 0px -100vw)' },
    ]);
    for (const { frames, options } of below) {
      expect(frames).toEqual([{ transform: 'translateY(-428px)' }, { transform: 'none' }]);
      // On top of the Opened row's makes-room, not in place of it.
      expect(options.composite).toBe('add');
    }
    // In step: one length and one curve.
    for (const { options } of played) {
      expect(options).toMatchObject({ duration: 250, easing: entry?.options.easing });
    }
  });

  test('slides up, uncovering nothing, when the entry is shorter than its card', async () => {
    await opens({ entry: 56 });
    expect(played.map(({ on }) => on)).toEqual(['line', 'after', 'earlier']);
    expect(played[0]?.frames[0]).toEqual({ transform: 'translateY(56px)' });
  });

  test('moves nothing when it was off the screen in the last frame', async () => {
    expect(await opens({ shown: false })).toEqual([]);
    expect(played).toEqual([]);
  });

  test('moves nothing under reduced motion', async () => {
    reduce = true;
    expect(await opens()).toEqual([]);
    expect(played).toEqual([]);
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EmblaCarouselType } from 'embla-carousel';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { photo } from '../test/msw/feed';
import { Swipe } from './Swipe';

// The swipe's glide (task 4.19, DESIGN.md §7, D-44): a press makes Embla jump, and a CSS transition on the track
// carries the photo across in `panel`. The transition must be on the track before Embla moves it, or the press jumps
// with no glide (the first build's bug, build journal §8 item 6: a click let React commit the class a frame late), and
// it must be off again as soon as a pointer goes down, or a drag lags behind the finger. jsdom has no layout, so
// nothing moves here: these tests read the track's classes at the moment Embla is told to move, through a wrapper
// around the real Embla. That the glide moves, and that reduced motion makes it a jump, is e2e/motion.spec.ts.

const moves = vi.hoisted(() => ({
  seen: [] as { index: number; jump: boolean | undefined; gliding: boolean }[],
}));

vi.mock('embla-carousel-react', async (importOriginal) => {
  const real = await importOriginal<typeof import('embla-carousel-react')>();
  const wrapped = new WeakSet<EmblaCarouselType>();
  const hook = (...args: Parameters<typeof real.default>) => {
    const result = real.default(...args);
    const embla = result[1];
    if (embla && !wrapped.has(embla)) {
      wrapped.add(embla);
      const scrollTo = embla.scrollTo;
      // What the track's classes are when Embla is asked to move it.
      embla.scrollTo = (index, jump) => {
        moves.seen.push({
          index,
          jump,
          gliding: embla.containerNode().classList.contains('transition-transform'),
        });
        scrollTo(index, jump);
      };
    }
    return result;
  };
  // The real hook carries a static `globalOptions`; the wrapper keeps the same shape.
  const useEmblaCarousel: typeof real.default = Object.assign(hook, {
    globalOptions: real.default.globalOptions,
  });
  return { ...real, default: useEmblaCarousel };
});

const photos = [photo('a', 'e', 0), photo('b', 'e', 1), photo('c', 'e', 2)];

function showSwipe() {
  render(<Swipe photos={photos} eagerPhotoId="a" size="screen" />);
  const swipe = screen.getByRole('group', { name: 'Photos, 3 photos' });
  const track = swipe.firstElementChild as HTMLElement;
  return { swipe, track };
}

// Embla wires up dragging only for a track that is laid out (`container.offsetParent`), which jsdom never reports. A
// parent stands in for it here, so a mousedown on the swipe reaches Embla's real drag handler and its `pointerDown`.
const offsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get(this: HTMLElement) {
      return this.parentElement;
    },
  });
});
afterAll(() => {
  if (offsetParent) Object.defineProperty(HTMLElement.prototype, 'offsetParent', offsetParent);
});

beforeEach(() => {
  moves.seen = [];
});

describe('the swipe’s glide', () => {
  test('a key glides: the track’s transition is on before Embla jumps, and a pointer going down turns it off', async () => {
    const user = userEvent.setup();
    const { swipe, track } = showSwipe();
    // At rest the track has no transition, so a drag follows the finger from the first frame.
    expect(track).not.toHaveClass('transition-transform');

    await user.tab();
    expect(swipe).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(moves.seen).toEqual([{ index: 1, jump: true, gliding: true }]);
    expect(track).toHaveClass('transition-transform', 'duration-(--duration-panel)', 'ease-out');

    // Embla's own pointerDown (a mousedown on the swipe) starts a drag: the transition goes at once.
    fireEvent.mouseDown(swipe, { button: 0 });
    expect(track).not.toHaveClass('transition-transform');
    fireEvent.mouseUp(document);
  });

  test('the laptop arrow glides too, and so does every press after a drag', async () => {
    const user = userEvent.setup();
    const { swipe, track } = showSwipe();

    await user.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(track).toHaveClass('transition-transform');
    // A tap on the photo is a pointer going down (and gives the swipe focus).
    await user.click(swipe);
    expect(swipe).toHaveFocus();
    expect(track).not.toHaveClass('transition-transform');
    // (jsdom measures nothing, so Embla never reports it can scroll back: the arrow keys stand in for Previous.)
    await user.keyboard('{ArrowLeft}');
    expect(moves.seen).toEqual([
      { index: 1, jump: true, gliding: true },
      { index: 0, jump: true, gliding: true },
    ]);
    expect(track).toHaveClass('transition-transform');
  });
});

// Task 4.22 (UX-04): a tap on a photo that isn't a swipe opens the entry at that photo. Embla 8 decides: once a drag
// has moved past its 10 px dragThreshold, its own click listener on the viewport (capture phase) stops the click, so
// React's onClick never hears it. These drive Embla's real drag handler (the offsetParent stand-in above).
describe('a tap opens; a swipe doesn’t', () => {
  function showOpenable(startIndex = 0) {
    const onOpen = vi.fn();
    render(
      <Swipe
        photos={photos}
        eagerPhotoId="a"
        size="screen"
        startIndex={startIndex}
        onOpen={onOpen}
      />,
    );
    const swipe = screen.getByRole('group', { name: 'Photos, 3 photos' });
    return { swipe, onOpen };
  }

  test('a tap opens at the photo shown, counted from 0', async () => {
    const user = userEvent.setup();
    const { swipe, onOpen } = showOpenable();

    await user.click(screen.getByRole('img', { name: 'Photo 1 of 3' }));
    expect(onOpen).toHaveBeenLastCalledWith(0);

    await user.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('img', { name: 'Photo 2 of 3' }));
    expect(onOpen).toHaveBeenLastCalledWith(1);
    expect(swipe).toHaveClass('cursor-pointer');
  });

  test('a drag past the threshold is a swipe: the click that ends it opens nothing', () => {
    const { swipe, onOpen } = showOpenable();
    const img = screen.getByRole('img', { name: 'Photo 1 of 3' });

    fireEvent.mouseDown(img, { button: 0, clientX: 300, clientY: 200 });
    fireEvent.mouseMove(document, { clientX: 200, clientY: 200 });
    fireEvent.mouseUp(document, { clientX: 200, clientY: 200 });
    fireEvent.click(img, { clientX: 200, clientY: 200 });
    expect(onOpen).not.toHaveBeenCalled();

    // The next press that doesn't move is a tap again.
    fireEvent.mouseDown(img, { button: 0, clientX: 200, clientY: 200 });
    fireEvent.mouseUp(document, { clientX: 200, clientY: 200 });
    fireEvent.click(img, { clientX: 200, clientY: 200 });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(swipe).toBeInTheDocument();
  });

  test('startIndex opens on that photo, which is the one that loads (the entry view, task 4.22)', async () => {
    const user = userEvent.setup();
    const { swipe } = showOpenable(2);
    expect(screen.getByRole('img', { name: 'Photo 3 of 3' })).toBeInTheDocument();
    // The photos before it aren't asked for until the reader goes back to them (design.md §6). Counted from the DOM,
    // not the accessibility tree: the slides not shown are aria-hidden, so a role query would miss them anyway.
    expect(swipe.querySelectorAll('img[src]')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Previous photo' }));
    expect(swipe.querySelectorAll('img[src]')).toHaveLength(2);
  });

  test('without onOpen a tap does nothing and the photo isn’t marked as tappable', async () => {
    const user = userEvent.setup();
    render(<Swipe photos={photos} eagerPhotoId="a" size="original" />);
    const swipe = screen.getByRole('group', { name: 'Photos, 3 photos' });
    await user.click(screen.getByRole('img', { name: 'Photo 1 of 3' }));
    expect(swipe).not.toHaveClass('cursor-pointer');
  });
});

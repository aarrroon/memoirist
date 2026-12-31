import { play } from '../../lib/play';

/**
 * The sealed entries on screen in the last painted frame. Read from the page as the entry opens, the answer can be
 * wrong: when the Opened row arrives in the same frame, everything measures 96 px lower than the browser is about to
 * draw it, and an entry just above the screen seems to be on it. (A browser without IntersectionObserver fails here,
 * as the module loads, and FeedEntry goes on without it.)
 */
const onScreen = new WeakSet<Element>();
const watch = new IntersectionObserver((records) => {
  for (const { target, isIntersecting } of records)
    if (isIntersecting) onScreen.add(target);
    else onScreen.delete(target);
});

/** Follows a sealed entry's article while its card is drawn. Returns how to stop. */
export function follow(article: Element): () => void {
  watch.observe(article);
  return () => watch.unobserve(article);
}

/**
 * A Loot Drop that opens while the feed shows it is as tall as its entry at once: several hundred pixels for a photo,
 * where its card was 112. So everything after it would drop in one frame (task 4.28's second review: layout shift
 * 0.27 on a phone). Here it is laid out in its new place, as the browser wants, and slides there from its old one over
 * `panel`, while the entry is uncovered in step, so nothing is ever drawn over anything else (DESIGN.md §7).
 *
 * - Only while any of the entry is on screen (`follow`). Below the screen there is nothing to see, and above it the browser's scroll
 *   anchoring holds what is being read still, which a transform on the feed would switch off.
 * - Added to `makes-room` (index.css), not in place of it: the Opened row can arrive at the same moment.
 * - Under reduced motion play() plays nothing, and the entry is swapped at once.
 *
 * Call it before the first paint of the open entry (a layout effect). Returns what it started, to cancel if the
 * entry goes. It loads after the feed, with play() (design.md §6): FeedEntry asks for it when it draws a sealed card.
 */
export function slideBelow(article: Element, card: HTMLElement, entry: HTMLElement): Animation[] {
  const room = entry.offsetHeight - card.offsetHeight;
  if (room === 0 || !onScreen.has(article)) return [];
  const started: (Animation | null)[] = [];
  if (room > 0) {
    // Uncovered downwards only: the photos run past the entry's sides on a phone, so the sides are never clipped.
    started.push(
      play(
        entry,
        [
          { clipPath: `inset(0px -100vw ${room}px -100vw)` },
          { clipPath: 'inset(0px -100vw 0px -100vw)' },
        ],
        { duration: 'panel', easing: 'out' },
      ),
    );
  }
  // Everything after the entry, at each level up to the screen: the rest of its week, the weeks after it, the foot.
  for (let at: HTMLElement | null = entry; at && at.id !== 'main'; at = at.parentElement) {
    for (let next = at.nextElementSibling; next; next = next.nextElementSibling) {
      started.push(
        play(next, [{ transform: `translateY(${-room}px)` }, { transform: 'none' }], {
          duration: 'panel',
          easing: 'out',
          composite: 'add',
        }),
      );
    }
  }
  return started.filter((animation) => animation !== null);
}

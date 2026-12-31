import { play } from '../../lib/play';
import { frontAt, TRAIL } from '../../lib/starPath';

// The sealing moment (task 4.28, MO-14, the UX run's decision 5, DESIGN.md §7): once capture's sheet or the seal panel
// has gone, the new sealed card fades in at its fixed size (200 ms) and its trail draws from the star toward You (400 ms
// from 150 ms), the light front riding it and settling at today's fraction. Loaded with capture and with the seal panel,
// never with the feed (design.md §6), and built with play(), because the feed can't import Motion (decision 9).
//
// D-10: it reads nothing but the drawing on the card, whose only fact is how far the light has come, which the card
// shows anyway. Nothing about the entry reaches this module, and the card keeps its place and size.

/** How many straight pieces the curve is followed in: each is under a pixel off it at the card's width. */
const STEPS = 16;

/** Uncovers a part of the drawing from its left edge to `part` of its width. The other sides reach a little past its
 *  box, because a stroke is drawn half outside it. */
const uncovered = (part: number): Keyframe => {
  const covered = (1 - Math.min(Math.max(part, 0), 1)) * 100;
  return { clipPath: `inset(-0.25rem ${covered.toFixed(2)}% -0.25rem -0.25rem)` };
};

/**
 * The keyframes that draw the star's trail: the dashed trail, the lit part of it, and the light front, which rides the
 * drawing until it is at `end`, its place on the card. The dashes already use the stroke's dash pattern, so a line is
 * uncovered from left to right instead (the curve never turns back). The steps are evenly spaced along the curve
 * (lib/starPath.ts), so one easing over the whole sequence moves all three together.
 */
export function drawingFrames(end: { x: number; y: number }) {
  // TODO(human) PRACTICE: Return three lists of keyframes, `trail`, `lit` and `front`, for `STEPS + 1` even steps along
  // the curve. The trail is uncovered from the star to You; the lit part, whose box ends at the light, from the star to
  // `end`; the front moves from the star to `end` and waits there.
  // Hint: frontAt(0 to 1) gives a point in the drawing's units. A transform moves the front from where it is already
  // drawn (`end`), so the last frame must be translate(0px, 0px): stopping early then leaves the card right.
  // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
  const points = Array.from({ length: STEPS + 1 }, (_, step) => frontAt(step / STEPS));
  const [start] = TRAIL.start;
  const [you] = TRAIL.end;
  return {
    trail: points.map(({ x }) => uncovered((x - start) / (you - start))),
    lit: points.map(({ x }) => uncovered((x - start) / (end.x - start))),
    front: points.map((point) => {
      const at = point.x < end.x ? point : end;
      return { transform: `translate(${at.x - end.x}px, ${at.y - end.y}px)` };
    }),
  };
  // └── END ANSWER ▲ ──
}

/**
 * Plays the moment on a card that has just been sealed: `card` is the element that fades in and holds the star. The
 * card is already drawn in its final state, so stopping early, or playing nothing, leaves it right. Under reduced
 * motion the card fades over `quick` and its trail is simply there. No card (sealed from a screen that shows none):
 * nothing.
 */
export function playSealing(card: Element | null | undefined): void {
  const front = card?.querySelector('use[href$="#front"]');
  if (!card || !front) return;
  play(card, [{ opacity: 0 }, { opacity: 1 }], {
    duration: 'base',
    easing: 'out',
    fill: 'backwards',
    reduced: 'fade',
  });
  const frames = drawingFrames({
    x: Number(front.getAttribute('x')),
    y: Number(front.getAttribute('y')),
  });
  const travel = {
    duration: 'travel',
    easing: 'inOut',
    delay: 'quick',
    fill: 'backwards',
  } as const;
  const trail = card.querySelector('use[href$="#trail"]');
  // The lit part is the drawing's one <path>. Before the light has moved there is none (lib/starPath.ts).
  const lit = card.querySelector('svg > path');
  if (trail) play(trail, frames.trail, travel);
  if (lit) play(lit, frames.lit, travel);
  play(front, frames.front, travel);
}

/** The card the feed drew for a sealed entry, or null on a screen without it. */
export function sealedCard(entryId: string): Element | null {
  return document.querySelector(`[data-entry-id="${entryId}"]`);
}

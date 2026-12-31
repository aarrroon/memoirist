import {
  animate,
  domMin,
  LazyMotion,
  MotionConfig,
  useMotionValue,
  useTransform,
} from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useState, type ReactNode } from 'react';
import { EASE, MOTION, prefersReducedMotion, type Duration, type Easing } from '../../lib/motion';
import { TRAVEL } from '../../lib/play';
import { frontAt, starPart, travelledPath } from '../../lib/starPath';

// A Loot Drop opening: the app's one big moment (task 4.28, MO-06, BM-09, the UX run's decision 44, DESIGN.md §7). The
// light front travels the rest of the trail to You (400 ms), You fills (150 ms), and the title and words fade up
// (250 ms from 450 ms): 700 ms in all. It plays the first time the opened Loot Drop's page is seen, and once.
//
// The app's only use of Motion (`motion/react`, D-13): a sequence of three parts, one of them a drawing worked out
// frame by frame, that a tap can finish. It is a module of its own, which EntryPage loads only when there is an opening
// to play, or for a sealed page on the day it opens, so an ordinary entry's page doesn't pay for it, and the feed never
// can (design.md §6).
//
// - It is mounted with the opened entry in hand (EntryPage), so nothing here can play before the server has opened
//   the Loot Drop (D-10). Its code may be fetched earlier, on the opening day, which the sealed page already names.
// - Nothing waits for it: the page under it is whole and live from the first frame, a tap or a key acts at once and
//   finishes the moment, and the seen mark is sent as the page is drawn.
// - It moves only opacity, `transform` and the light inside the drawing, so nothing on the page shifts.

/** A token's length in seconds, which is what Motion counts in. */
const seconds = (ms: number) => ms / 1000;

/** How far the words rise, in pixels: the `rise-in` keyframe's 0.5rem (index.css). */
const RISE = 8;

/** A token's curve as the four numbers Motion takes. */
const curve = (name: Easing) => EASE[name].match(/-?[\d.]+/g)!.map(Number) as Bezier;
type Bezier = [number, number, number, number];

const timing = (at: number, duration: Duration | 'travel', easing: Easing) => ({
  at: seconds(at),
  duration: seconds(duration === 'travel' ? TRAVEL : MOTION[duration]),
  ease: curve(easing),
});

export default function LootDropOpening(props: LootDropOpeningProps) {
  return (
    // Motion's own switch, for its transforms. It would let the light travel (a path isn't a transform to it), so the
    // sequence below asks as well and leaves everything that moves out (DESIGN.md §7). LazyMotion, the
    // `m` elements and `domMin` leave Motion's gestures, dragging and layout animations out: 36 kB gzipped, not 54.
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMin} strict>
        <Opening {...props} />
      </LazyMotion>
    </MotionConfig>
  );
}

interface LootDropOpeningProps {
  /** How far the light had come when the page last showed it, 0 to 1. At 1 it is there already, and You fills at once. */
  from: number;
  /** The drawing's sentence for screen readers (DESIGN.md §8). */
  label: string;
  /** What stands under the star from the first frame: when it was written and opened. */
  foot: ReactNode;
  /** The page itself, its title first. */
  children: ReactNode;
}

function Opening({ from, label, foot, children }: LootDropOpeningProps) {
  // Read once: the moment is over before a change of the setting could matter.
  const [reduced] = useState(prefersReducedMotion);
  // The three things that change, each 0 to 1, and what is drawn from them. Motion runs values on one clock of its own.
  // Given elements instead, it hands opacity to the browser, whose clock starts at once, while the light waits for the
  // first free frame: on a busy first draw, You filled 100 ms before the light got there.
  const travelled = useMotionValue(reduced ? 1 : from);
  const filled = useMotionValue(reduced ? 1 : 0);
  const shown = useMotionValue(0);
  const lit = useTransform(travelled, (part) => travelledPath(part) ?? '');
  const frontX = useTransform(travelled, (part) => frontAt(part).x);
  const frontY = useTransform(travelled, (part) => frontAt(part).y);
  const frontOpacity = useTransform(filled, [0, 1], [1, 0]);
  const rise = useTransform(shown, [0, 1], [reduced ? 0 : RISE, 0]);

  useEffect(() => {
    // TODO(human) PRACTICE: Play the opening as one sequence, and let a tap or a key finish it. The light (`travelled`)
    // goes from `from` to 1; then You fills (`filled`, 0 to 1); the words (`shown`, 0 to 1) come up from 50 ms after
    // the light arrives. When the light has no way left to go, the rest starts at once. Under reduced motion only the
    // words fade, over `quick`.
    // Hint: animate() takes a list of [value, keyframes, options], and `at` in the options is a start time in seconds
    // from the beginning, so the parts can overlap. It returns controls: complete() jumps to the end, and is what a
    // tap wants; stop() is for the clean-up. Listen on the document in the capture phase, and never call
    // preventDefault: the tap must still do what it was meant to.
    // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
    const arrives = from < 1 ? TRAVEL : 0;
    const wordsAt = arrives + MOTION.moment - MOTION.panel - TRAVEL;
    const controls = reduced
      ? animate(shown, [0, 1], timing(0, 'quick', 'out'))
      : animate([
          [travelled, [from, 1], timing(0, 'travel', 'inOut')],
          [filled, [0, 1], timing(arrives, 'quick', 'out')],
          [shown, [0, 1], timing(wordsAt, 'panel', 'out')],
        ]);
    const skip = () => controls.complete();
    const listeners = new AbortController();
    const { signal } = listeners;
    document.addEventListener('pointerdown', skip, { capture: true, signal });
    document.addEventListener('keydown', skip, { capture: true, signal });
    void controls.then(() => listeners.abort());
    return () => {
      listeners.abort();
      controls.stop();
    };
    // └── END ANSWER ▲ ──
  }, [from, reduced, travelled, filled, shown]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {/* The travelling star's own parts and classes (components/TravellingStar.tsx), with the light moving. */}
        <svg
          viewBox="0 0 240 96"
          className="block h-auto w-full"
          role="img"
          aria-label={label}
          focusable="false"
        >
          <use href={starPart('specks')} className="text-ink-2 opacity-50" />
          <use href={starPart('trail')} className="text-control" />
          <m.path
            d={lit}
            className="fill-none stroke-accent"
            strokeWidth={2}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <use href={starPart('star')} className="twinkle text-accent" />
          <use href={starPart('you')} className="fill-page text-ink" />
          <m.g style={{ opacity: filled }}>
            <use href={starPart('you')} className="fill-accent text-accent" />
          </m.g>
          {!reduced && (
            <m.g style={{ x: frontX, y: frontY, opacity: frontOpacity }}>
              <use href={starPart('front')} className="text-accent" />
            </m.g>
          )}
        </svg>
        {foot}
      </div>
      <m.div data-opening-words style={{ opacity: shown, y: rise }}>
        {children}
      </m.div>
    </div>
  );
}

import { X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { useMarkSeen, EntrySummary } from '../../api/lootDrops';
import { problemMessage } from '../../api/problem';
import { StarMark } from '../../components/TravellingStar';
import { cn } from '../../lib/cn';
import { displayTitle } from '../../lib/displayTitle';
import { useArriving } from '../../lib/motion';

/**
 * The row's name in the store of what arrives next (lib/motion.ts), which otherwise holds entries' ids. The feed marks
 * it as it asks what has opened (useUnlockWatch), so a row drawn after that rises in.
 */
export const OPENED_ROW = 'opened-row';

/** Whether the top of the screen's content, where the row goes in, is still in view: read before the row is drawn. */
const placeInView = () =>
  (document.getElementById('main')?.firstElementChild?.getBoundingClientRect().top ?? 0) >= 0;

/**
 * The *Opened* row (D-10, D-41, DESIGN.md §4 Feed, task 4.8): while a Loot Drop has just opened, it takes On this
 * day's place at the top of the feed. The star mark in the accent, "A Loot Drop opened" over its display title, and a
 * 44 px dismiss button. Opening the Loot Drop (its page marks it seen) or dismissing it takes it away; the next one,
 * if any, takes its place. The strip holds at most 20 (API_CONTRACT), so the others are counted, not listed.
 * The dismiss comes from the feed, which outlives this row: dismissing the only row unmounts it, and a failed
 * dismiss brings it back still saying why.
 */
export function OpenedRow({
  rows,
  alone,
  markSeen,
}: {
  rows: readonly EntrySummary[];
  /** Nothing stood in its place before: On this day has no memories to give it up. */
  alone: boolean;
  markSeen: ReturnType<typeof useMarkSeen>;
}) {
  // A Loot Drop opened while the feed was on screen (task 4.28, DESIGN.md §7): the row rises in, once. Loaded with the
  // feed, or put back by a failed dismiss, it is simply there. Where nothing stood before, the feed slides down to make
  // room for it (index.css), but only while the row's place is on screen. Further down the browser holds what is on
  // screen still as the row goes in above it (scroll anchoring), and a transform on the feed would switch that off,
  // so everything there would move for no reason the reader can see.
  // Its classes go when it has risen, or a week loaded later would slide in too.
  const arriving = useArriving(OPENED_ROW);
  const [rising, setRising] = useState(arriving);
  const [inView] = useState(placeInView);
  const first = rows[0];
  if (!first) return null;
  const name = displayTitle(first) ?? 'A Loot Drop';
  const more = rows.length - 1;

  return (
    <section
      aria-label="Opened Loot Drops"
      className={cn(
        'flex flex-col gap-2',
        rising && ['animate-rise-in', alone && inView && 'makes-room'],
      )}
      onAnimationEnd={() => setRising(false)}
    >
      <div className="flex min-h-16 items-center gap-4">
        <Link
          to={`/entries/${first.id}`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-4"
        >
          <span className="flex size-10 shrink-0 items-center justify-center text-accent">
            <StarMark size={24} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-small font-strong">A Loot Drop opened</span>
            <span className="line-clamp-1 text-small text-ink-2">
              {name}
              {more > 0 && `, and ${more} more`}
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => markSeen.mutate(first.id)}
          aria-label={`Dismiss: ${name}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2"
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      {markSeen.isError && (
        <p role="alert" className="text-small text-ink-2">
          {problemMessage(markSeen.error)}
        </p>
      )}
    </section>
  );
}

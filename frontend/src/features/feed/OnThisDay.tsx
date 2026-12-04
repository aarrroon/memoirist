import { BookOpen, ChevronRight, FileText, Image, Mic } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router';
import type { EntrySummary } from '../../api/lootDrops';
import { displayTitle } from '../../lib/displayTitle';
import { fromOnThisDay } from '../../lib/entryLinks';
import { yearsAgo, type IsoDate } from '../../lib/time';
import { useUiStore } from '../../stores/ui';

/**
 * *On this day* (task 4.14, D-32, DESIGN.md §4 Feed): one 64 px row at the top of the feed, or below the first entry
 * while an Opened row has its place (D-41). It names the newest memory and counts the rest; pressing it opens the list
 * in place and the chevron turns down. With nothing from this day it draws nothing at all, so an empty strip never
 * hints that something sealed or deleted is waiting (D-10).
 *
 * The tile shows what the first memory holds as an icon, not its photo: a summary carries no file URL (D-24), and
 * even the 480 px thumbnail (D-43) would be far over a 40 px tile.
 *
 * Task 4.22:
 * - Open or closed is kept in the UI store for the visit, so the list is still open after a memory and Back (BM-05).
 * - The list opens with grid rows, 0fr to 1fr, as its rows fade in, and closes quicker (DESIGN.md §7, MO-13): the
 *   `opens-in-place` utility in index.css. So it is always in the page once there are memories, and while closed it
 *   is inert and hidden from screen readers, so neither Tab nor a screen reader finds links nobody can see. The row
 *   was pressed just before, so the list pushing the feed down is the one layout move DESIGN.md §7 allows.
 * - Each memory opens with `fromOnThisDay`, so its page says how long ago it was and leads to the next one.
 * - A row's hover is `--raised`, not `--surface`, because its tile is already `--surface` (decision 60).
 */
export function OnThisDay({ rows, today }: { rows: readonly EntrySummary[]; today: IsoDate }) {
  const open = useUiStore((s) => s.onThisDayOpen);
  const setOpen = useUiStore((s) => s.setOnThisDayOpen);
  const listId = useId();
  const first = rows[0];
  if (!first) return null;
  const more = rows.length - 1;

  return (
    <section aria-label="On this day" className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className="flex min-h-16 w-full items-center gap-4 text-left"
      >
        <KindTile summary={first} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-small font-strong">On this day</span>
          <span className="line-clamp-1 text-small text-ink-2">
            {nameOf(first)}
            {more > 0 && `, and ${more} more`}
          </span>
        </span>
        <ChevronRight
          size={20}
          aria-hidden
          className={`shrink-0 text-ink-2 transition-transform ${open ? 'rotate-90 duration-(--duration-base) ease-out' : 'duration-(--duration-quick) ease-in'}`}
        />
      </button>
      <div
        id={listId}
        data-open={open || undefined}
        inert={!open}
        aria-hidden={open ? undefined : true}
        className="opens-in-place"
      >
        <div>
          <ul className="flex flex-col pt-2 pb-1">
            {rows.map((row) => (
              <li key={row.id}>
                <Link
                  to={`/entries/${row.id}`}
                  state={fromOnThisDay}
                  className="-mx-3 flex min-h-11 items-center gap-4 rounded-sm px-3 py-2 transition-colors duration-(--duration-quick) hover:bg-raised focus-visible:-outline-offset-2"
                >
                  <KindTile summary={row} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="line-clamp-2 text-body">{nameOf(row)}</span>
                    <span className="text-small text-ink-2">{yearsAgo(row.entryDate, today)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function nameOf(summary: EntrySummary): string {
  return displayTitle(summary) ?? 'Entry';
}

/** A 40 px tile on `--surface` naming what the entry holds first (as Recently deleted's rows do, task 4.12). */
function KindTile({ summary }: { summary: EntrySummary }) {
  const Icon =
    summary.firstMediaKind === 'PHOTO'
      ? Image
      : summary.firstMediaKind === 'PAGE_SCAN'
        ? BookOpen
        : summary.firstMediaKind === 'VOICE_NOTE'
          ? Mic
          : FileText;
  return (
    <span
      aria-hidden
      className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-surface text-ink-2"
    >
      <Icon size={20} />
    </span>
  );
}

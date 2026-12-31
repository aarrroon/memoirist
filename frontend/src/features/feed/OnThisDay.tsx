import { BookOpen, ChevronRight, FileText, Image, Mic } from 'lucide-react';
import { useId, useState } from 'react';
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
 * The tile shows the memory's first picture (task 4.26, REVIEW.md #29, DESIGN.md §4): the server signs one small URL
 * for each row (`thumbnailUrl`, the 480 px thumbnail or the next size up, D-43). A thumbnail is over 2x a 40 px tile
 * but well under 50 KB, which the design check allows (D-43). A memory with no picture (a voice note, words only),
 * or a picture that fails to load (a URL that has expired), shows the icon of what it holds instead.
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
        <KindTile key={first.id} summary={first} />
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

/**
 * A 40 px tile on `--surface`: the entry's first picture when the server sent one (task 4.26), otherwise an icon naming
 * what the entry holds first (as Recently deleted's rows do, task 4.12). The picture is decorative (`alt=""`): the
 * row's words already name the memory. Its box is fixed, so nothing moves when it arrives (design.md §6), and it loads
 * lazily, because the feed's first photo is the one that loads at once.
 */
function KindTile({ summary }: { summary: EntrySummary }) {
  const [failed, setFailed] = useState(false);
  if (summary.thumbnailUrl && !failed) {
    return (
      <img
        src={summary.thumbnailUrl}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="size-10 shrink-0 rounded-sm bg-surface object-cover"
      />
    );
  }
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

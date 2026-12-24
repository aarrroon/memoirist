import { BookOpen, FileText, Image, Mic } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import {
  dropDeletedRow,
  useEraseEntry,
  useRecentlyDeleted,
  useRestoreEntry,
  type DeletedRow,
} from '../../api/deleted';
import type { Entry } from '../../api/entries';
import { problemMessage } from '../../api/problem';
import { useMe } from '../../api/users';
import { ListLoading, LoadError } from '../../components/LoadState';
import { Page } from '../../components/Page';
import { StarMark } from '../../components/TravellingStar';
import { Button } from '../../components/ui/button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../../components/ui/dialog';
import { cn } from '../../lib/cn';
import { isFocusable, useDialog } from '../../lib/dialog';
import { leave } from '../../lib/motion';
import { displayTitle } from '../../lib/displayTitle';
import {
  dayIn,
  erasureDay,
  formatDayMonth,
  formatShortDay,
  formatWeekRange,
  todayIn,
  weekOf,
  type IsoDate,
} from '../../lib/time';
import { useOutline } from '../../lib/useDelayed';

// Recently deleted, at /recently-deleted (task 4.12, D-30, F-18, DESIGN.md §6 `#deleted`): the entries the user
// deleted, the most recent first, each with its memory date and the day the daily sweep erases it, and *Restore* and
// *Erase now*. A sealed Loot Drop is a locked row the server has redacted (D-10): its memory date, the day it opens
// and *Restore, still sealed*. Reached from You, the laptop's side nav and, on a phone, the foot of the Timeline
// (task 4.25, decision 62). Restoring needs no question, as it
// undoes nothing; erasing asks first, because it can't be undone.

/** What the screen says after a restore or an erase, where the row was. */
type Said =
  { kind: 'restored'; entry: Entry } | { kind: 'erased' } | { kind: 'failed'; message: string };
/** `key` goes up with each one, so each notice is a new line that fades in (task 4.23). */
type Notice = Said & { key: number };

export function RecentlyDeletedPage() {
  const me = useMe();
  const deleted = useRecentlyDeleted();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice | null>(null);
  // The row being asked about, and its Erase now button, which gets focus back if the user keeps the entry. The row
  // is kept while the question fades out, so its words don't change as it goes (lib/dialog.ts, DESIGN.md §7).
  const erasing = useDialog<DeletedRow>();
  const eraseButton = useRef<HTMLButtonElement | null>(null);
  // Restoring or erasing takes the row, and the button that was pressed, off the page; focus goes to the notice
  // that says what happened instead of falling back to the top of the document (DESIGN.md §8, decision 15).
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const said = useRef(0);
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  // Task 4.23 (DESIGN.md §7, "An entry or row leaves"): once the server has answered, the notice is drawn and takes
  // focus first, because leave() makes the row inert and its button would drop focus on <body>; then the row fades,
  // its gap closes, and the cache drops it before the list is read again. Under reduced motion it goes at once.
  const rowElements = useRef(new Map<string, HTMLLIElement>());
  const say = (next: Said, alsoNow?: () => void) => {
    flushSync(() => {
      alsoNow?.();
      said.current += 1;
      setNotice({ ...next, key: said.current });
    });
    noticeRef.current?.focus();
  };
  const takeOut = (entryId: string) =>
    leave(rowElements.current.get(entryId) ?? null, () => dropDeletedRow(queryClient, entryId));

  const restore = useRestoreEntry({
    leaving: async (entry) => {
      say({ kind: 'restored', entry });
      await takeOut(entry.id);
    },
  });
  // The question closes in the same commit as the notice is drawn, so its focus trap has let go when the notice
  // takes focus.
  const erase = useEraseEntry({
    leaving: async (entryId) => {
      say({ kind: 'erased' }, erasing.hide);
      await takeOut(entryId);
    },
  });

  const rows = useMemo(
    () => deleted.data?.pages.flatMap((page) => page.items) ?? [],
    [deleted.data],
  );

  const failed = (error: unknown, alsoNow?: () => void) =>
    say({ kind: 'failed', message: problemMessage(error) }, alsoNow);
  const onRestore = (row: DeletedRow) =>
    restore.mutate(row.id, { onError: (error) => failed(error) });
  const onErase = (row: DeletedRow) =>
    erase.mutate(row.id, { onError: (error) => failed(error, erasing.hide) });

  // Task 4.25 (REVIEW.md #32, #47): one *Can't reach memoirist* block for both queries, whose *Try again* refetches
  // whichever failed; and the list fades in over its outline, only if the outline was drawn (#34).
  const deletedFailed = deleted.isError && !deleted.data;
  const cantLoad = deletedFailed || (me.isError && !me.data);
  const outline = useOutline(!(deleted.data && me.data) && !cantLoad);

  let body;
  if (cantLoad) {
    body = <LoadError error={deletedFailed ? deleted.error : me.error} />;
  } else if (!deleted.data || !me.data) {
    body = <ListLoading label="Opening Recently deleted…" rows={3} show={outline.show} />;
  } else if (rows.length === 0) {
    body = <p className={cn('text-body text-ink-2', outline.reveal)}>Nothing is waiting here.</p>;
  } else {
    const zone = me.data.timezone;
    body = (
      <div className={cn('flex flex-col gap-4', outline.reveal)}>
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {rows.map((row) => (
            <li
              key={row.id}
              ref={(element) => {
                // React 19 calls a ref callback with the element, and its returned cleanup on removal.
                if (element) rowElements.current.set(row.id, element);
                return () => {
                  rowElements.current.delete(row.id);
                };
              }}
            >
              <DeletedEntry
                row={row}
                zone={zone}
                busy={restore.isPending || erase.isPending}
                onRestore={() => onRestore(row)}
                onErase={(button) => {
                  eraseButton.current = button;
                  erasing.show(row);
                }}
              />
            </li>
          ))}
        </ul>
        {deleted.hasNextPage && (
          <Button
            variant="quiet"
            className="self-start"
            disabled={deleted.isFetchingNextPage}
            onClick={() => void deleted.fetchNextPage()}
          >
            Show more
          </Button>
        )}
      </div>
    );
  }

  return (
    <Page title="Recently deleted">
      <p className="text-body text-ink-2">
        Entries wait here for 30 days, then they are erased with their photos.
      </p>
      {/* One live region for both outcomes, so a screen reader hears what happened; empty until something does. */}
      <div role="status" className="empty:hidden">
        {notice && (
          <NoticeLine
            key={notice.key}
            notice={notice}
            noticeRef={noticeRef}
            today={me.data ? todayIn(me.data.timezone) : undefined}
          />
        )}
      </div>
      {body}

      <AlertDialog
        open={erasing.open}
        onOpenChange={(open) => {
          if (!open) erasing.hide();
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            // Kept: back to the row's Erase now. Erased: the effect above moves focus to the notice.
            event.preventDefault();
            if (isFocusable(eraseButton.current)) eraseButton.current.focus();
          }}
        >
          <AlertDialogTitle className="font-display text-title">
            {erasing.subject?.isLocked ? 'Erase this Loot Drop now?' : 'Erase this entry now?'}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-body text-ink-2">
            {erasing.subject?.isLocked
              ? 'It is erased unopened, at once. This can’t be undone.'
              : 'It is erased with its photos and voice notes, at once. This can’t be undone.'}
          </AlertDialogDescription>
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialogCancel asChild>
              <Button variant="secondary">Keep it</Button>
            </AlertDialogCancel>
            <Button
              variant="danger"
              disabled={erase.isPending}
              onClick={() => erasing.subject && onErase(erasing.subject)}
            >
              Erase
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}

function NoticeLine({
  notice,
  noticeRef,
  today,
}: {
  notice: Notice;
  noticeRef: RefObject<HTMLParagraphElement | null>;
  /** A week of another year names its year (task 4.23, UX-13). */
  today: IsoDate | undefined;
}) {
  if (notice.kind === 'failed') {
    return (
      <p
        ref={noticeRef}
        tabIndex={-1}
        className="animate-fade-in text-body text-danger outline-none"
      >
        {notice.message}
      </p>
    );
  }
  if (notice.kind === 'erased') {
    return (
      <p ref={noticeRef} tabIndex={-1} className="animate-fade-in text-body outline-none">
        Erased.
      </p>
    );
  }
  const { entry } = notice;
  const { start, end } = weekOf(entry.entryDate);
  return (
    <p
      ref={noticeRef}
      tabIndex={-1}
      className="flex animate-fade-in flex-wrap items-center gap-x-4 text-body outline-none"
    >
      <span>
        {entry.isLocked ? 'Restored, still sealed, to' : 'Restored to'} the week of{' '}
        {formatWeekRange(start, end, today)}.
      </span>
      <Link
        to={`/weeks/${entry.weeklyLogId}`}
        className="flex min-h-11 items-center font-strong text-accent"
      >
        Go there
      </Link>
    </p>
  );
}

/**
 * One row (DESIGN.md §6 `#deleted`, round 3 mockup): a 48 px tile naming what the entry holds, the display title over
 * "13 Oct 2026. Erased on 27 Nov", then *Restore* (secondary) and *Erase now* (quiet). The tile is an icon, not a
 * photo: a row carries no file URL (API_CONTRACT §Entries, The row). A sealed row reads only ids and dates (D-10).
 */
function DeletedEntry({
  row,
  zone,
  busy,
  onRestore,
  onErase,
}: {
  row: DeletedRow;
  zone: string;
  busy: boolean;
  onRestore: () => void;
  onErase: (button: HTMLButtonElement) => void;
}) {
  const erased = row.deletedAt ? formatDayMonth(erasureDay(row.deletedAt, zone)) : null;
  const written = formatShortDay(row.entryDate);
  const name = row.isLocked ? `Loot Drop, ${written}` : (displayTitle(row) ?? 'Entry');
  const opens = row.unlockDate ? formatShortDay(dayIn(row.unlockDate, zone)) : null;
  // Each date is kept on one line ("27 Dec", never "27 / Dec"); the sentence may wrap between them.
  const day = (text: string) => <span className="whitespace-nowrap">{text}</span>;
  const line = row.isLocked ? (
    <>
      {opens && <>Opens {day(opens)}. </>}
      {erased && <>Erased unopened on {day(erased)}</>}
    </>
  ) : (
    <>
      {day(written)}.{erased && <> Erased on {day(erased)}</>}
    </>
  );
  const titleId = `deleted-${row.id}`;

  return (
    <article aria-labelledby={titleId} className="flex gap-4 py-4">
      <Tile row={row} />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col">
          <h2 id={titleId} className="line-clamp-2 text-body font-strong">
            {name}
          </h2>
          <p className="text-small text-ink-2">{line}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={busy}
            aria-label={`${row.isLocked ? 'Restore, still sealed,' : 'Restore'} ${name}`}
            onClick={onRestore}
          >
            {row.isLocked ? 'Restore, still sealed' : 'Restore'}
          </Button>
          <Button
            variant="quiet"
            tone="danger"
            disabled={busy}
            aria-label={`Erase now ${name}`}
            onClick={(event) => onErase(event.currentTarget)}
          >
            Erase now
          </Button>
        </div>
      </div>
    </article>
  );
}

function Tile({ row }: { row: DeletedRow }) {
  const icon = row.isLocked ? (
    <StarMark size={20} />
  ) : row.firstMediaKind === 'PHOTO' ? (
    <Image size={20} aria-hidden />
  ) : row.firstMediaKind === 'PAGE_SCAN' ? (
    <BookOpen size={20} aria-hidden />
  ) : row.firstMediaKind === 'VOICE_NOTE' ? (
    <Mic size={20} aria-hidden />
  ) : (
    <FileText size={20} aria-hidden />
  );
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-12 shrink-0 items-center justify-center rounded-sm bg-surface',
        row.isLocked ? 'text-accent' : 'text-ink-2',
      )}
    >
      {icon}
    </span>
  );
}

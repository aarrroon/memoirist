import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useEras, type Era, type ErasLocationState } from '../../api/eras';
import { useMe } from '../../api/users';
import { ListLoading, LoadError } from '../../components/LoadState';
import { Page } from '../../components/Page';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/cn';
import { pictureUrl } from '../../lib/media';
import { eraLength, formatEraDates, todayIn } from '../../lib/time';
import { useOutline } from '../../lib/useDelayed';
import { EraForm } from './EraForm';
import { eraRows } from './eraTree';

// The Eras, at /eras (DESIGN.md §6 `#eras`, task 4.9): each Era a row with its cover (or its initial), its name in
// `title`, its dates and length; Eras inside another are indented 24 px under it (D-22). New Era opens the form.
export function ErasPage() {
  const eras = useEras();
  const [creating, setCreating] = useState(false);
  // Task 4.25 (REVIEW.md #34): the list fades in over its outline, only if the outline was drawn.
  const outline = useOutline(eras.isPending);
  return (
    <Page
      title="Eras"
      action={
        <Button onClick={() => setCreating(true)}>
          <Plus size={20} aria-hidden />
          New Era
        </Button>
      }
    >
      <DeletedLine />
      {eras.isPending ? (
        <ListLoading label="Opening your Eras…" show={outline.show} />
      ) : eras.isError ? (
        <LoadError error={eras.error} />
      ) : eras.data.length === 0 ? (
        <p className={cn('text-body text-ink-2', outline.reveal)}>
          An Era is a stretch of your life with a name: a house, a job, a trip. Give it its dates
          and your weeks file themselves under it.
        </p>
      ) : (
        <ul
          className={cn('flex flex-col divide-y divide-line border-b border-line', outline.reveal)}
        >
          {eraRows(eras.data).map(({ era, nested }) => (
            <li key={era.id}>
              <EraRow era={era} nested={nested} />
            </li>
          ))}
        </ul>
      )}
      <EraForm open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

/**
 * After *Delete Era* (task 4.23, UX-02, F-10): useDeleteEra opens this list with the Era's name in the router state,
 * and the list says what happened in a polite status line that takes focus, because the button that was pressed
 * has gone with its page (decision 15). The words are kept in this screen's state and the history entry's state is
 * cleared, so a reload or a later Back to this list doesn't say it again.
 */
function DeletedLine() {
  const location = useLocation();
  const navigate = useNavigate();
  const [deleted] = useState(() => (location.state as ErasLocationState | null)?.deleted ?? null);
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!deleted) return;
    line.current?.focus({ preventScroll: true });
    void navigate('.', { replace: true, state: null });
  }, [deleted, navigate]);
  return (
    <p role="status" ref={line} tabIndex={-1} className="text-body outline-none empty:hidden">
      {deleted && `Deleted ${deleted}. Its weeks and entries are still in your journal.`}
    </p>
  );
}

/** One Era as a link row: cover or initial, name, then "23–25 Oct 2026 · 3 days" (DESIGN.md §6). */
export function EraRow({ era, nested = false }: { era: Era; nested?: boolean }) {
  return (
    <Link
      to={`/eras/${era.id}`}
      className={cn('hover-row flex min-h-14 items-center gap-4 py-4', nested && 'pl-6')}
    >
      <EraThumb era={era} size={nested ? 'small' : 'large'} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-display text-title">{era.title}</span>
        <span className="text-small text-ink-2">
          <EraDates era={era} />
        </span>
      </span>
      <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-2" />
    </Link>
  );
}

/**
 * An Era's dates, then how long it lasts: "1 Jan 2024 – 3 Feb 2025 · 1 year, 1 month" (DESIGN.md §6). An ongoing Era
 * runs to today in the user's zone. Task 4.25 (REVIEW.md #39, UX-17): the line may wrap only at the dot, so the dates
 * stay together and so does the length ("1 year, 1 / month" broke mid-phrase on a phone).
 */
export function EraDates({ era }: { era: Pick<Era, 'startDate' | 'endDate'> }) {
  const me = useMe();
  const today = me.data ? todayIn(me.data.timezone) : null;
  const end = era.endDate ?? today;
  const length = end ? eraLength(era.startDate, end) : null;
  return (
    <>
      <span className="whitespace-nowrap">{formatEraDates(era.startDate, era.endDate)}</span>
      {length && (
        <>
          {' · '}
          <span className="whitespace-nowrap">{length}</span>
        </>
      )}
    </>
  );
}

/**
 * The Era's cover in a 64 px tile (48 inside another Era), drawn from the photo's thumbnail (D-43, task 4.18; until
 * then this list showed the initial, because the original was 10 to 20 times too big). Without a cover, or while its
 * entry is sealed or in Recently deleted, the tile shows the Era's initial at the same size (design.md §10).
 */
function EraThumb({ era, size }: { era: Era; size: 'large' | 'small' }) {
  const box = size === 'large' ? 'size-16' : 'size-12';
  if (era.cover) {
    // Decoration beside the Era's name, which the link already reads, so alt is empty.
    return (
      <img
        src={pictureUrl(era.cover, 'thumbnail')}
        alt=""
        width={size === 'large' ? 64 : 48}
        height={size === 'large' ? 64 : 48}
        loading="lazy"
        decoding="async"
        className={cn(box, 'shrink-0 rounded-sm bg-surface object-cover')}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        box,
        'flex shrink-0 items-center justify-center rounded-sm bg-raised font-display text-title',
      )}
    >
      {era.title.trim().charAt(0).toUpperCase()}
    </span>
  );
}

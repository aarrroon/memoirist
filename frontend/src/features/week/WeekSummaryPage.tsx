import { ChevronRight, Image, Mic } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import type { Entry, Week, WeekEra } from '../../api/feed';
import { ApiProblem, problemMessage } from '../../api/problem';
import { useMe } from '../../api/users';
import { useEditWeek, useSetWeekClosed, useWeek } from '../../api/weeks';
import { Field, FormDialog } from '../../components/FormDialog';
import { ListLoading, LoadError, NotHere } from '../../components/LoadState';
import { ShellAction } from '../../components/shell/ShellAction';
import { StarMark } from '../../components/TravellingStar';
import { Unseen } from '../../components/Unseen';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/cn';
import { useOpening } from '../../lib/dialog';
import { entryDisplayTitle } from '../../lib/displayTitle';
import { pictureUrl } from '../../lib/media';
import { useOutline } from '../../lib/useDelayed';
import {
  barDay,
  dayIn,
  formatDay,
  formatEraDates,
  formatShortDay,
  isWithin,
  todayIn,
} from '../../lib/time';
import { SoundtrackField } from '../music/SoundtrackField';
import { SoundtrackPlayer } from '../music/SoundtrackPlayer';
import { mediaCounts, summarise, type Thumbnail } from './summary';

// A week's summary, at /weeks/:weekId (task 4.10, D-25, F-15, DESIGN.md §6 `#week`): its name, dates and Eras, a
// stats row, a few thumbnails, the tags used that week, then one bar per entry in day order. Close week (F-12) sits at
// the foot; Edit week is in the shell's bar (task 4.27). Everything comes from GET /weekly-logs/{id}; sealed Loot
// Drops arrive redacted (D-10) and are drawn as a star, the day and the opening date only, never counted.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function WeekSummaryPage() {
  const { weekId = '' } = useParams();
  const week = useWeek(weekId);
  const me = useMe();
  const failed = (week.isError && !week.data) || (me.isError && !me.data);
  const outline = useOutline(!(week.data && me.data) && !failed);

  if (failed) {
    const error = week.error ?? me.error;
    // Task 4.25 (REVIEW.md #47, UX-15): no "Week" heading while nothing about the week is known. A week that isn't
    // the user's says so; anything else is the one *Can't reach memoirist* block, whose *Try again* refetches both.
    if (error instanceof ApiProblem && error.kind === 'not-found') {
      return <NotHere line="This week isn’t in your journal." />;
    }
    return <LoadError error={error} heading="h1" />;
  }
  if (!week.data || !me.data) {
    return <ListLoading label="Opening this week…" rows={5} show={outline.show} />;
  }
  // Every entry of the week is in Recently deleted (or erased): the week has left the feed, so the user goes back
  // there (F-15 edge case, D-30). It comes back when one is restored.
  if (week.data.entries.length === 0) return <Navigate to="/" replace />;
  return <WeekView week={week.data} zone={me.data.timezone} reveal={outline.reveal} />;
}

function WeekView({ week, zone, reveal }: { week: Week; zone: string; reveal: string }) {
  const [renaming, setRenaming] = useState(false);
  // Edit week is made on each opening and kept while it fades out (lib/dialog.ts, DESIGN.md §7).
  const opening = useOpening(renaming);
  const setClosed = useSetWeekClosed(week.id);
  // What the last change here did, in a polite status line (task 4.23, UX-08, as Tags does): the page stays, so
  // the buttons keep focus and the line is only heard. Its key makes the same words twice a new line, said again.
  const [said, setSaid] = useState<{ text: string; key: number } | null>(null);
  const say = (text: string) => setSaid((now) => ({ text, key: (now?.key ?? 0) + 1 }));
  const summary = summarise(week);
  const thisWeek = isWithin(todayIn(zone), week.startDate, week.endDate);
  // The heading is the week's own name; without one it is "This week" or its dates. The dates are said once
  // (CLAUDE.md, design rules: no fact repeated on a screen), so the line under a heading of dates leaves them out.
  const name =
    week.title ?? (thisWeek ? 'This week' : formatEraDates(week.startDate, week.endDate));
  const datesInHeading = !week.title && !thisWeek;

  return (
    <section className={cn('flex flex-col gap-8', reveal)}>
      <title>{`${name} · memoirist`}</title>
      {/* Edit week is the screen's one quiet action, at the right of the shell's bar (task 4.27, DESIGN.md §4 Shell,
          the round 3 mockup); it sat at the foot beside Close week before. */}
      <ShellAction>
        <Button variant="quiet" onClick={() => setRenaming(true)}>
          Edit week
        </Button>
      </ShellAction>
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-heading">{name}</h1>
        {/* With an Era link the line is a 44 px row (task 4.25, REVIEW.md #40, UX-18: the link was 52 x 18 px); its
            -12 px margins give the row's extra height back to the gaps around it, so the words don't move. */}
        <p className={cn('text-small text-ink-2', week.eras.length > 0 && '-my-3')}>
          {!datesInHeading && formatEraDates(week.startDate, week.endDate)}
          {week.eras.length > 0 && (
            <>
              {datesInHeading ? 'In ' : ', in '}
              <EraList eras={week.eras} />
            </>
          )}
          {week.isClosed && (datesInHeading && week.eras.length === 0 ? 'Closed' : ' · Closed')}
        </p>
        {/* The week's own soundtrack (D-35, task 4.15). It belongs to the week, not to an entry, so it shows even when
            every entry is sealed (API_CONTRACT §Weekly logs). */}
        {week.soundtrack && <SoundtrackPlayer uri={week.soundtrack} />}
      </header>

      {/* Phase 4 (F-22, D-28): the AI-written summary of a closed week goes here, at the top of the view (D-25).
          Phase 1 draws nothing in its place. */}

      {summary.entries > 0 && (
        <div className="flex flex-col gap-4">
          <dl className="flex divide-x divide-line">
            <Stat figure={summary.entries} label={summary.entries === 1 ? 'entry' : 'entries'} />
            {summary.photos > 0 && (
              <Stat figure={summary.photos} label={summary.photos === 1 ? 'photo' : 'photos'} />
            )}
            {summary.voiceNotes > 0 && (
              <Stat
                figure={summary.voiceNotes}
                label={summary.voiceNotes === 1 ? 'voice note' : 'voice notes'}
              />
            )}
          </dl>
          {summary.thumbnails.length > 0 && <Thumbnails thumbnails={summary.thumbnails} />}
          {summary.tags.length > 0 && (
            <ul aria-label="Tags this week" className="flex flex-wrap gap-x-2">
              {summary.tags.map((tag) => (
                <li key={tag.id}>
                  <Link
                    to={`/entries?tag=${encodeURIComponent(tag.id)}`}
                    aria-label={`${tag.name}, ${plural(tag.count, 'entry', 'entries')}`}
                    className="flex min-h-11 items-center"
                  >
                    <span className="flex h-8 items-center gap-1 rounded-full border border-control px-3 text-small">
                      {tag.name} <span className="text-ink-2">{tag.count}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <section aria-labelledby="week-entries" className="flex flex-col gap-4">
        <h2 id="week-entries" className="font-display text-title">
          Entries
        </h2>
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {week.entries.map((entry) => (
            <li key={entry.id}>
              {entry.isLocked ? (
                <SealedBar entry={entry} zone={zone} />
              ) : (
                <EntryBar entry={entry} />
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col items-start gap-2">
        <div className="flex flex-wrap gap-2">
          {/* Alone at the foot since Edit week moved to the bar (task 4.27): its 12 px sides reach into the gutter, so
              its word sits on the column's edge, as the entry view's Delete entry does. */}
          <Button
            variant="quiet"
            className="-ml-3"
            disabled={setClosed.isPending}
            aria-busy={setClosed.isPending}
            onClick={() => {
              const closing = !week.isClosed;
              setClosed.mutate(closing, {
                // F-12: a closed week still takes new entries.
                onSuccess: () =>
                  say(closing ? 'Week closed. You can still add to it.' : 'Week reopened.'),
              });
            }}
          >
            {week.isClosed ? 'Reopen week' : 'Close week'}
          </Button>
        </div>
        <p role="status" className="text-small empty:hidden">
          {said && (
            <span key={said.key} className="animate-fade-in">
              {said.text}
            </span>
          )}
        </p>
        {setClosed.isError && (
          <p role="alert" className="text-small text-danger">
            {problemMessage(setClosed.error)}
          </p>
        )}
      </div>
      {opening > 0 && (
        <EditWeek
          key={opening}
          week={week}
          open={renaming}
          onClose={() => setRenaming(false)}
          onSaved={() => say('Week saved.')}
        />
      )}
    </section>
  );
}

/** "Grampians Long Weekend and The Brunswick Years", each a link to its Era (D-22: the week's Eras, pinned first). */
function EraList({ eras }: { eras: WeekEra[] }) {
  return eras.map((era, index) => (
    <Fragment key={era.id}>
      {index > 0 && (index === eras.length - 1 ? ' and ' : ', ')}
      {/* inline-flex, so its 44 px height makes the line's height (a plain inline link's padding wouldn't). */}
      <Link
        to={`/eras/${era.id}`}
        className="inline-flex min-h-11 items-center text-ink underline underline-offset-4"
      >
        {era.title}
      </Link>
    </Fragment>
  ));
}

/** One figure of the stats row (DESIGN.md §4 Controls): the figure in `title` over its label in `meta`. */
function Stat({ figure, label }: { figure: number; label: string }) {
  return (
    <div className="flex flex-1 flex-col-reverse px-4 first:pl-0">
      <dt className="text-meta text-ink-2">{label}</dt>
      <dd className="font-display text-title">{new Intl.NumberFormat('en-AU').format(figure)}</dd>
    </div>
  );
}

/**
 * Up to ten pictures, five across in equal square tiles (DESIGN.md §6). They are a picture of the week, not a way in:
 * the bars below open the entries, so the tiles add no Tab stops. The first one is the screen's first photo, so it
 * loads at once; the rest are lazy (design.md §6). Each tile draws the photo's thumbnail (D-43, task 4.18).
 */
function Thumbnails({ thumbnails }: { thumbnails: Thumbnail[] }) {
  return (
    <ul aria-label="Photos this week" className="grid grid-cols-5 gap-1">
      {thumbnails.map(({ media, entry }, index) => (
        <li key={media.id}>
          <img
            src={pictureUrl(media, 'thumbnail')}
            alt={`${media.purpose === 'PAGE_SCAN' ? 'Diary page' : 'Photo'} from ${entryDisplayTitle(entry) ?? formatDay(entry.entryDate)}`}
            width={media.width ?? 96}
            height={media.height ?? 96}
            decoding="async"
            loading={index === 0 ? 'eager' : 'lazy'}
            fetchPriority={index === 0 ? 'high' : undefined}
            className="aspect-square w-full rounded-sm bg-surface object-cover"
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * A week bar (DESIGN.md §4 Rows): the day, the display title (D-24), the media counts, and a chevron.
 *
 * Named from its own words, as the Timeline's rows (task 4.25): "Quiet day, Tuesday 24 November, 1 photo". The short
 * day column is hidden from screen readers and the full date said after the title instead; until 4.25 an
 * `aria-label` said the same in its own order, so "Tue" on screen wasn't in the name (axe's
 * label-content-name-mismatch, WCAG 2.5.3) and voice control couldn't count on what it showed.
 */
function EntryBar({ entry }: { entry: Entry }) {
  const title = entryDisplayTitle(entry) ?? 'Entry';
  const { pictures, voiceNotes } = mediaCounts(entry);
  return (
    <Link to={`/entries/${entry.id}`} className="hover-row flex min-h-14 items-center gap-4 py-2">
      <span aria-hidden className="w-14 shrink-0 text-small text-ink-2">
        {barDay(entry.entryDate)}
      </span>
      <span className="line-clamp-2 min-w-0 flex-1 text-body">
        {title}
        <Unseen>{`, ${formatDay(entry.entryDate)}`}</Unseen>
      </span>
      <span className="flex shrink-0 items-center gap-3 text-small text-ink-2">
        {pictures > 0 && (
          <span className="flex items-center gap-1">
            <Image size={16} aria-hidden />
            <Unseen>,</Unseen>
            {` ${pictures} `}
            <Unseen>{pictures === 1 ? 'photo' : 'photos'}</Unseen>
          </span>
        )}
        {voiceNotes > 0 && (
          <span className="flex items-center gap-1">
            <Mic size={16} aria-hidden />
            <Unseen>,</Unseen>
            {` ${voiceNotes} `}
            <Unseen>{voiceNotes === 1 ? 'voice note' : 'voice notes'}</Unseen>
          </span>
        )}
        <ChevronRight size={16} aria-hidden />
      </span>
    </Link>
  );
}

/**
 * A sealed Loot Drop's bar (DESIGN.md §4 Sealed row, F-15): the day, the star mark and "Loot Drop", and the day it
 * opens. It reads only the entry's date and unlock date; never a title, tags, media or a padlock (D-10, D-41).
 */
function SealedBar({
  entry,
  zone,
}: {
  entry: Pick<Entry, 'id' | 'entryDate' | 'unlockDate'>;
  zone: string;
}) {
  const opens = entry.unlockDate ? `Opens ${formatShortDay(dayIn(entry.unlockDate, zone))}` : null;
  return (
    // Named from its own words, as EntryBar: "Loot Drop, Saturday 24 October, Opens 25 Oct 2027" (task 4.25).
    <Link to={`/entries/${entry.id}`} className="hover-row flex min-h-14 items-center gap-4 py-2">
      <span aria-hidden className="w-14 shrink-0 text-small text-ink-2">
        {barDay(entry.entryDate)}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2 text-body">
        <StarMark size={16} className="text-accent" />
        <span>
          Loot Drop
          <Unseen>{`, ${formatDay(entry.entryDate)}`}</Unseen>
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-3 text-small text-ink-2">
        {opens && (
          <span>
            <Unseen>,</Unseen>
            {` ${opens}`}
          </span>
        )}
        <ChevronRight size={16} aria-hidden />
      </span>
    </Link>
  );
}

const TITLE_ERROR = 'A week’s name is at most 200 characters.';

/**
 * Edit week (F-12): its name and its soundtrack (D-35, task 4.15). A name left empty calls the week by its dates
 * again. Both go on every save, since the PUT is a full replace (D-26).
 */
function EditWeek({
  week,
  open,
  onClose,
  onSaved,
}: {
  week: Week;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(week.title ?? '');
  const [soundtrack, setSoundtrack] = useState(week.soundtrack);
  const rename = useEditWeek(week);
  const fieldError =
    title.trim().length > 200 ||
    (rename.error instanceof ApiProblem && rename.error.fieldErrors?.title)
      ? TITLE_ERROR
      : undefined;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Edit week"
      pending={rename.isPending}
      error={rename.isError && !fieldError ? problemMessage(rename.error) : null}
      onSubmit={() => {
        if (title.trim().length > 200) return;
        rename.mutate(
          { title, soundtrack },
          {
            onSuccess: () => {
              onClose();
              onSaved();
            },
          },
        );
      }}
    >
      <Field
        label="Name"
        hint="Leave it empty to call the week by its dates."
        value={title}
        onChange={setTitle}
        maxLength={200}
        autoComplete="off"
        error={fieldError}
      />
      <SoundtrackField value={soundtrack} onChange={setSoundtrack} />
    </FormDialog>
  );
}

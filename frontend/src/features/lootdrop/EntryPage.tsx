import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, CornerUpLeft, PenLine, Trash2 } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import type { Entry } from '../../api/entries';
import { useEntry, useMarkSeen, useOpened, useReplies } from '../../api/lootDrops';
import { useOnThisDay } from '../../api/onThisDay';
import { ApiProblem, problemMessage } from '../../api/problem';
import { templatesQuery } from '../../api/templates';
import { useMe } from '../../api/users';
import { useWeek } from '../../api/weeks';
import { LoadError, NotHere } from '../../components/LoadState';
import { Page } from '../../components/Page';
import { RichText } from '../../components/RichText';
import { ShellAction } from '../../components/shell/ShellAction';
import { Swipe } from '../../components/Swipe';
import { TravellingStar } from '../../components/TravellingStar';
import { Button } from '../../components/ui/button';
import { VoiceNote } from '../../components/VoiceNote';
import { displayTitle, entryDisplayTitle } from '../../lib/displayTitle';
import { fromOnThisDay, readEntryLinkState } from '../../lib/entryLinks';
import { isPicture, storedSeconds } from '../../lib/media';
import { hasText } from '../../lib/tiptap';
import {
  dayIn,
  formatDay,
  formatShortDay,
  formatWeekRange,
  openedLabel,
  todayIn,
  yearsAgo,
  type IsoDate,
} from '../../lib/time';
import { useNow } from '../../lib/useNow';
import { useUiStore } from '../../stores/ui';
import { preloadCapture } from '../capture/preload';
import { DeleteEntryDialog } from '../deleted/DeleteEntryDialog';
import { DateUnknownBadge } from '../feed/DateUnknownBadge';
import { SoundtrackPlayer } from '../music/SoundtrackPlayer';
import { LootDropPage } from './LootDropPage';
import { useUnlockWatch } from './useUnlockWatch';

// /entries/:entryId (task 4.8, DESIGN.md §6). While the entry is a sealed Loot Drop this is the Loot Drop page; once
// it has opened it is the opened Loot Drop (DESIGN.md §4), and opening it here marks it seen, which takes it out of
// the feed's Opened row (D-10). An entry that was never sealed is shown plainly with the same parts. Task 4.21 (F-09,
// decision 59): *Edit* is the page's one quiet action at the top right (in the shell's bar since task 4.27); the foot
// says where the entry lives; and Delete waits at the very end, below a hairline, no longer the only action under the
// text.
// Task 4.16 (D-33): an opened Loot Drop offers *Reply to past you* as the page's one primary button and lists its
// replies; a reply says which Loot Drop it answers.
export function EntryPage() {
  const { entryId = '' } = useParams();
  const entry = useEntry(entryId);
  const me = useMe();
  const now = useNow();
  // A Loot Drop on screen opens itself when its moment comes (F-07).
  // Memoised, so the watch's own memo and timer re-run only when the entry changes, not on every render.
  const watched = useMemo(() => (entry.data?.isLocked ? [entry.data] : []), [entry.data]);
  useUnlockWatch(watched, now);
  // Task 4.28: the Loot Drop this page has shown sealed. If the server opens it now, its opening plays, whatever the
  // Opened list says. On the day it opens, the opening's code is fetched ahead.
  const [sealedHere, setSealedHere] = useState<string | null>(null);
  const sealed = watched[0];
  if (sealed && sealed.id !== sealedHere) setSealedHere(sealed.id);
  const opensToday =
    sealed?.unlockDate && me.data
      ? dayIn(sealed.unlockDate, me.data.timezone) <= todayIn(me.data.timezone, now)
      : false;
  useEffect(() => {
    if (opensToday) void loadOpening().catch(() => undefined);
  }, [opensToday]);

  if (entry.isError || me.isError) {
    const error = entry.error ?? me.error;
    // Task 4.25 (REVIEW.md #47): an entry that isn't the user's (or was erased) says so; anything else is the one
    // *Can't reach memoirist* block, as the screen's heading, whose *Try again* refetches whichever query failed.
    if (error instanceof ApiProblem && error.kind === 'not-found') {
      return <NotHere line={problemMessage(error)} />;
    }
    return <LoadError error={error} heading="h1" />;
  }
  if (!entry.data || !me.data) return <Arriving />;
  const zone = me.data.timezone;
  if (entry.data.isLocked) {
    return <LootDropPage entry={entry.data} zone={zone} birthday={me.data.birthday} now={now} />;
  }
  if (entry.data.unlockDate === null) {
    return <OpenEntry key={entry.data.id} entry={entry.data} zone={zone} now={now} />;
  }
  return (
    <OpenedLootDrop
      key={entry.data.id}
      entry={entry.data}
      openedAt={Date.parse(entry.data.unlockDate)}
      watched={sealedHere === entry.data.id}
      zone={zone}
      now={now}
    />
  );
}

/** The line while the entry, or its opening, is on its way. */
function Arriving() {
  return (
    <p role="status" className="text-body text-ink-2">
      Opening…
    </p>
  );
}

/**
 * An opened Loot Drop, with or without its opening (task 4.28, MO-06, DESIGN.md §7). It plays the first time the page is
 * seen: while the Loot Drop is still in the Opened list, or when it opened on this very page a moment ago (`watched`).
 * Drawing the page marks it seen (OpenEntry), so the answer is taken once, before that, and kept. It is only ever
 * mounted with the entry the server has opened (D-10).
 */
function OpenedLootDrop({
  entry,
  openedAt,
  watched,
  zone,
  now,
}: {
  entry: Entry;
  openedAt: number;
  watched: boolean;
  zone: string;
  now: Date;
}) {
  const opened = useOpened(openedAt);
  const [plays, setPlays] = useState<boolean | null>(watched || null);
  if (plays === null) {
    // Usually the feed has just read the list. If it can't be read, the page is shown without the moment.
    if (opened.data?.some((row) => row.id === entry.id)) setPlays(true);
    else if (!opened.isFetching || opened.failureCount > 0) setPlays(false);
  }
  // Its code loads now, unless the sealed page fetched it ahead on the opening day (EntryPage above). By hand, not with React.lazy: Suspense may hold a new screen back for up to 300 ms
  // after its code is in, and a load that fails must show the page, not an error.
  const [code, setCode] = useState(opening);
  useEffect(() => {
    if (!plays || code) return;
    let gone = false;
    loadOpening().then(
      (loaded) => !gone && setCode(loaded),
      () => !gone && setPlays(false),
    );
    return () => {
      gone = true;
    };
  }, [plays, code]);

  if (plays === null || (plays && !code)) return <Arriving />;
  return (
    <OpenEntry
      entry={entry}
      zone={zone}
      now={now}
      // On its opening day the light has reached You, so a page that was showing it has none of the way left to draw.
      // Otherwise nobody knows how far it had come when it was last seen: it makes the whole journey.
      moment={plays && code ? { Opening: code.default, from: watched ? 1 : 0 } : undefined}
    />
  );
}

type OpeningModule = typeof import('./LootDropOpening');
let opening: OpeningModule | null = null;
const loadOpening = async () => (opening = await import('./LootDropOpening'));

/** An entry that can be read: an opened Loot Drop with its whole trail lit, or an ordinary entry. */
function OpenEntry({
  entry,
  zone,
  now,
  moment,
}: {
  entry: Entry;
  zone: string;
  now: Date;
  /** The opening to play around the page (task 4.28), for a Loot Drop seen for the first time. */
  moment?: { Opening: OpeningModule['default']; from: number };
}) {
  const opened = entry.unlockDate !== null;
  const navigate = useNavigate();
  const openCapture = useUiStore((s) => s.openCapture);
  const [deleting, setDeleting] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const markSeen = useMarkSeen();
  const marked = useRef<string | null>(null);
  const { mutate } = markSeen;
  useEffect(() => {
    // Opening it counts as seeing it (D-10): once per entry, and safe to repeat on the server anyway.
    if (!opened || marked.current === entry.id) return;
    marked.current = entry.id;
    mutate(entry.id);
  }, [opened, entry.id, mutate]);

  // After Edit's Save (task 4.21): capture names this entry to land on, as the feed's card does after a save. Here it
  // is already on screen, so once the sheet has gone the heading takes focus, with no jump (DESIGN.md §7).
  const heading = useRef<HTMLHeadingElement>(null);
  const landing = useUiStore((s) => s.landing?.id === entry.id && !s.captureShown);
  useEffect(() => {
    if (!landing) return;
    useUiStore.getState().clearLanding();
    heading.current?.focus({ preventScroll: true });
  }, [landing]);

  const photos = entry.media.filter(isPicture);
  const notes = entry.media.filter((media) => !isPicture(media));
  // Decision 16 (REVIEW #3): an untitled entry is named by its date, said once, as the heading.
  const title = entry.title ?? formatDay(entry.entryDate, { year: true });
  // Task 4.22: the feed's link says which photo was tapped, and whether this is a memory from On this day.
  const link = readEntryLinkState(useLocation().state);
  const firstPhoto = Math.min(link.photo ?? 0, Math.max(0, photos.length - 1));
  const ago = link.onThisDay ? yearsAgo(entry.entryDate, todayIn(zone, now)) : null;
  // "1 year ago" under its date (BM-05): `meta` in --ink-2.
  const agoLine = ago && <p className="text-meta text-ink-2">{ago}</p>;

  const answers = entry.replyToEntryId && <AnswersLink entryId={entry.replyToEntryId} />;

  const page = (
    <Page title={title} headingRef={heading}>
      {/* Edit is the page's one quiet action, at the right of the shell's bar: the phone's top bar, or the laptop's
          back-link row (task 4.27, DESIGN.md §4 Shell; it sat beside the heading from task 4.21). Capture opens from
          state, so the button is handed over as its opener: Cancel brings focus back here (task 4.20). Its code
          starts loading as a pointer or the keyboard reaches the button (MO-03). */}
      <ShellAction>
        <Button
          variant="quiet"
          onPointerEnter={preloadCapture}
          onFocus={preloadCapture}
          onClick={(event) => openCapture('entry', { edit: entry.id, opener: event.currentTarget })}
        >
          Edit
        </Button>
      </ShellAction>
      {/* An opened Loot Drop's star stands above all this, outside the page (below, task 4.28). */}
      {!opened && (
        <div className="order-first flex flex-col gap-2">
          {entry.title && (
            <div className="flex flex-col">
              <p className="text-small font-strong">{formatDay(entry.entryDate, { year: true })}</p>
              {agoLine}
            </div>
          )}
          {answers}
        </div>
      )}
      {/* An untitled entry's date is its heading (decision 16), so "1 year ago" comes straight after it. */}
      {!opened && !entry.title && agoLine}
      {/* A photo dump's undated photos (D-34, UX-11): the same badge and date picker as on the feed's card. */}
      {entry.dateUnknown && <DateUnknownBadge entry={entry} zone={zone} />}
      {photos.length > 0 && (
        <Swipe
          photos={photos}
          eagerPhotoId={photos[firstPhoto]?.id ?? null}
          size="original"
          startIndex={firstPhoto}
        />
      )}
      {hasText(entry.contentJson) && (
        <RichText document={entry.contentJson} className="text-read" />
      )}
      {notes.map((note, index) => (
        <VoiceNote
          key={note.id}
          src={note.fileUrl}
          seconds={storedSeconds(note)}
          name={notes.length > 1 ? `voice note ${index + 1} of ${notes.length}` : 'voice note'}
        />
      ))}
      {/* Task 4.15 (D-35): Spotify loads only when Play is tapped. */}
      {entry.soundtrack && <SoundtrackPlayer uri={entry.soundtrack} />}
      {entry.tags.length > 0 && (
        <ul aria-label="Tags" className="flex flex-wrap gap-x-4">
          {entry.tags.map((tag) => (
            <li key={tag.id} className="text-small text-ink-2">
              <Link
                to={`/entries?tag=${encodeURIComponent(tag.id)}`}
                className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
              >
                {tag.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <WhereItLives entry={entry} />
      {opened && entry.replyIds.length > 0 && <Replies ids={entry.replyIds} />}
      {/* Task 4.16 (D-33, DESIGN.md §4 Opened Loot Drop): an opened Loot Drop leads with Reply to past you, the page's
          one primary button. Capture opens from state, not from a Trigger, so the button is handed over as its opener:
          focus comes back to it when the reply sheet closes without a save (DESIGN.md §8; task 4.16, then 4.20). */}
      {opened && (
        <Button
          variant="primary"
          className="self-start"
          onClick={(event) =>
            openCapture('entry', { replyTo: entry.id, opener: event.currentTarget })
          }
        >
          <PenLine size={20} aria-hidden />
          Reply to past you
        </Button>
      )}
      {link.onThisDay && <NextFromThisDay entryId={entry.id} today={todayIn(zone, now)} />}
      {/* Task 4.12 (F-09): Delete asks first, then the entry waits in Recently deleted for 30 days (D-30). Task 4.21
          (decision 59): it was the only action under the text, and was pressed by mistake while looking for Edit.
          Now Edit is at the top, and Delete is last on the page, after a hairline. Task 4.23: its words are --danger
          (decision 61), and the Journal opens with a toast that offers Undo (decision 20). */}
      <div className="border-t border-line pt-4">
        <Button
          ref={deleteButton}
          variant="quiet"
          tone="danger"
          className="-ml-3"
          onClick={() => setDeleting(true)}
        >
          <Trash2 size={20} aria-hidden />
          Delete entry
        </Button>
      </div>
      <DeleteEntryDialog
        entryId={entry.id}
        sealed={false}
        open={deleting}
        onOpenChange={setDeleting}
        returnFocus={deleteButton}
        onDeleted={() => void navigate('/', { replace: true })}
      />
    </Page>
  );
  if (!entry.unlockDate) return page;

  // An opened Loot Drop: the star with its whole trail lit, its two dates, then the page. The opening (task 4.28) draws
  // the same star with its light arriving, and the page fading up under it, in the same places.
  const label = `A star whose light set out on ${formatDay(entry.entryDate, { year: true })}. It has reached you.`;
  const foot = (
    <>
      <p className="flex justify-between gap-4 text-meta text-ink-2">
        <span>Written {formatShortDay(entry.entryDate)}</span>
        <span>{openedLabel(entry.unlockDate, zone, now)}</span>
      </p>
      {agoLine}
      {answers}
    </>
  );
  if (moment) {
    return (
      <moment.Opening from={moment.from} label={label} foot={foot}>
        {page}
      </moment.Opening>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <TravellingStar fraction={1} opened specks label={label} className="w-full" />
        {foot}
      </div>
      {page}
    </div>
  );
}

/**
 * Where the entry lives (DESIGN.md §6 Entry, REVIEW #3, task 4.21): "In the week of 16–22 November, part of New job
 * and Uni Days. Written from the Trip day template.", each name a link. The week comes from the entry's weeklyLogId,
 * its Eras from GET /weekly-logs/{id}, and the template from the user's templates. The line keeps its space while
 * they load, and says nothing it can't read (a template deleted since is left out, D-06).
 */
function WhereItLives({ entry }: { entry: Entry }) {
  const week = useWeek(entry.weeklyLogId);
  const templates = useQuery({ ...templatesQuery(), enabled: entry.templateId !== null });
  const template = templates.data?.find((t) => t.id === entry.templateId) ?? null;
  const link = 'font-strong text-accent underline-offset-4 hover:underline';
  if (week.isError) return null;
  return (
    <p className="min-h-6 text-small text-ink-2">
      {week.data && (
        <>
          In{' '}
          <Link to={`/weeks/${week.data.id}`} className={link}>
            {week.data.title ??
              `the week of ${formatWeekRange(week.data.startDate, week.data.endDate)}`}
          </Link>
          {week.data.eras.length > 0 && ', part of '}
          {week.data.eras.map((era, index) => (
            <Fragment key={era.id}>
              {index > 0 && (index === week.data.eras.length - 1 ? ' and ' : ', ')}
              <Link to={`/eras/${era.id}`} className={link}>
                {era.title}
              </Link>
            </Fragment>
          ))}
          .
        </>
      )}
      {week.data && template && (
        <>
          {' '}
          Written from the{' '}
          <Link to="/templates" className={link}>
            {template.name}
          </Link>{' '}
          template.
        </>
      )}
    </p>
  );
}

/**
 * The end of a memory opened from *On this day* (task 4.22, BM-05): a row to the next memory from this day, in the
 * strip's own order, newest year first, and from the last one a row back to the Journal, where the strip is still
 * open (the UI store). Only days with memories exist, so there is never a step through empty days (D-32). The list
 * is the feed's own query, usually still cached; until it arrives, or if this entry is no longer in it (the day
 * changed), nothing is drawn: the row sits at the end of the page, so drawing it late moves nothing above it.
 */
function NextFromThisDay({ entryId, today }: { entryId: string; today: IsoDate }) {
  const memories = useOnThisDay();
  const rows = memories.data ?? [];
  const index = rows.findIndex((row) => row.id === entryId);
  if (index < 0) return null;
  const next = rows[index + 1];
  const row = 'hover-row flex min-h-14 items-center justify-between gap-4 py-3';
  return (
    // A hairline above only: Delete's own hairline follows it (task 4.21).
    <nav aria-label="On this day" className="border-t border-line">
      {next ? (
        <Link to={`/entries/${next.id}`} state={fromOnThisDay} className={row}>
          <span className="flex min-w-0 flex-col">
            <span className="text-small font-strong">
              Next from this day · {yearsAgo(next.entryDate, today)}
            </span>
            <span className="line-clamp-2 text-small text-ink-2">
              {displayTitle(next) ?? 'Entry'}
            </span>
          </span>
          <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-2" />
        </Link>
      ) : (
        <Link to="/" className={row}>
          {/* DESIGN.md §6 Entry: the last memory's row says only this (task 4.22 review). */}
          <span className="text-small font-strong">Back to the Journal</span>
          <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-2" />
        </Link>
      )}
    </nav>
  );
}

/**
 * On a reply: the Loot Drop it answers (task 4.16, D-33, F-07 "each shows a link to the other"). Its own line keeps
 * 44 px while the Loot Drop is read, so nothing moves. A Loot Drop sealed again since shows no title, as the server
 * sends none (D-10); one deleted or erased since is a 404, and the line goes: the reply stands on its own.
 */
function AnswersLink({ entryId }: { entryId: string }) {
  const target = useEntry(entryId);
  if (target.isError) return null;
  const answered = target.data;
  const name = answered
    ? answered.isLocked
      ? 'a Loot Drop, sealed again'
      : (entryDisplayTitle(answered) ?? `your Loot Drop of ${formatShortDay(answered.entryDate)}`)
    : null;
  return (
    <p className="flex min-h-11 items-center gap-2 text-small text-ink-2">
      <CornerUpLeft size={16} aria-hidden className="shrink-0" />
      {name && (
        <span>
          In reply to{' '}
          <Link to={`/entries/${entryId}`} className="font-strong text-accent">
            {name}
          </Link>
        </span>
      )}
    </p>
  );
}

/**
 * On an opened Loot Drop: the entries that answer it, oldest first (task 4.16, D-33). Each row is a link with a
 * chevron (design.md §8), its display title over "Written 26 Nov 2026". Rows still loading keep their 44 px.
 */
function Replies({ ids }: { ids: string[] }) {
  const { replies, pending } = useReplies(ids);
  if (replies.length === 0 && pending === 0) return null;
  return (
    <section aria-labelledby="replies-heading" className="flex flex-col gap-2">
      <h2 id="replies-heading" className="font-display text-title">
        {replies.length + pending === 1 ? 'Your reply' : 'Your replies'}
      </h2>
      <ul className="flex flex-col">
        {replies.map((reply) => (
          <li key={reply.id} className="border-b border-line first:border-t">
            <Link
              to={`/entries/${reply.id}`}
              className="flex min-h-11 items-center justify-between gap-4 py-3"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-body font-strong">
                  {entryDisplayTitle(reply) ?? 'Reply'}
                </span>
                <span className="text-meta text-ink-2">
                  Written {formatShortDay(reply.entryDate)}
                </span>
              </span>
              <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-2" />
            </Link>
          </li>
        ))}
        {Array.from({ length: pending }, (_, index) => (
          <li key={`pending-${index}`} aria-hidden className="h-11 border-b border-line" />
        ))}
      </ul>
    </section>
  );
}

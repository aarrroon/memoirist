import {
  lazy,
  memo,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Link, useNavigate } from 'react-router';
import type { Entry } from '../../api/feed';
import { RichText } from '../../components/RichText';
import { Swipe } from '../../components/Swipe';
import { VoiceNote } from '../../components/VoiceNote';
import { cn } from '../../lib/cn';
import type { EntryLinkState } from '../../lib/entryLinks';
import { isPicture as isImage, storedSeconds } from '../../lib/media';
import { useArriving } from '../../lib/motion';
import { useUiStore } from '../../stores/ui';
import { hasText } from '../../lib/tiptap';
import { entryDisplayTitle } from '../../lib/displayTitle';
import { dayLabel, dayParts, formatDay } from '../../lib/time';
import { DateUnknownBadge } from './DateUnknownBadge';
import { SoundtrackPlayer } from '../music/SoundtrackPlayer';
import { EntryMenu } from './EntryMenu';
import { SealedCard } from './SealedCard';

// Seal as Loot Drop from the menu (task 4.21): the panel and its date picker load on the first Seal (design.md §6).
const SealFromMenu = lazy(() => import('./SealFromMenu'));

// What slides the feed when a Loot Drop opens in it (task 4.28). A sealed card asks for it as it is drawn, so it is in
// hand before the card can open; if it never came, the entry simply takes its place at once.
let below: typeof import('./slideBelow') | null = null;
const loadBelow = async () => (below = await import('./slideBelow'));

// One entry in the feed (tasks 4.4 and 4.5, DESIGN.md §4 Feed, D-41): the day line, the swipe of its photos,
// then 12 px below the title, the caption (three lines, drawn from its TipTap JSON), its voice notes, its soundtrack
// (task 4.15: a placeholder row until Play is tapped, D-35) and its tags.

/**
 * The link into the entry on its title or display title (task 4.22, DESIGN.md §4 Feed): the text's own colour and no
 * underline until hovered (Tailwind's `hover:` applies only where a pointer can hover, so a tap leaves nothing
 * behind). `relative` and a see-through `::before` 12 px above and below make a one-line title 48 px to tap
 * (design.md §9) without moving anything.
 */
const titleLink =
  'relative underline-offset-4 decoration-1 before:absolute before:inset-x-0 before:-inset-y-3 hover:underline';

/** An untitled entry's caption link: already taller than 44 px, so it needs no reach beyond its text (task 4.22
 *  review). */
const captionLink = 'block underline-offset-4 decoration-1 hover:underline';

/** The column's gap is 8 px, but a title link reaches 12 px: the controls beside it sit above that reach, so their
 *  own 44 px targets stay whole (task 4.22 review, design.md §9). */
const aboveTitleReach = 'relative z-10';

/** D-24's label for an entry with no title and no caption: what its first media item is. An entry with nothing
 *  at all can't be saved (D-23), and D-24 names no label for it, so it shows none. */
function mediaLabel(entry: Entry): string | null {
  const first = entry.media[0];
  if (!first) return null;
  if (first.purpose === 'PAGE_SCAN') return 'Diary page';
  return isImage(first) ? 'Photo' : 'Voice note';
}

/**
 * Brings a just-saved entry into view and gives it focus (task 4.20, DESIGN.md §7 "Save from capture"): the page
 * jumps, with no smooth scroll, so the entry's top sits one gap below its week's sticky Era and week line. An entry
 * already in view, in the upper half of the screen, stays where it is.
 *
 * `inPlace` (a photo dump, task 4.20 review): never jump. The first entry filed is the oldest day, usually far down
 * the feed, and DESIGN.md §7 asks only for the filed entries on screen to rise in; the toast's Go there is the way to
 * the rest. It takes focus only if its top is already on screen, and focus otherwise stays on Write.
 */
function land(article: HTMLElement, inPlace: boolean) {
  const line = article.closest('section')?.firstElementChild;
  const list = article.parentElement;
  const under =
    line instanceof HTMLElement
      ? (Number.parseFloat(getComputedStyle(line).top) || 0) + line.offsetHeight
      : 0;
  const gap = list ? Number.parseFloat(getComputedStyle(list).rowGap) || 0 : 0;
  const { top } = article.getBoundingClientRect();
  if (inPlace) {
    if (top >= under && top < window.innerHeight) article.focus({ preventScroll: true });
    return;
  }
  if (top < under || top > window.innerHeight / 2) {
    window.scrollTo({ top: window.scrollY + top - under - gap, behavior: 'instant' });
  }
  article.focus({ preventScroll: true });
}

/**
 * An entry that was just saved, restored or filed (markArriving) rises in once, but not while capture still covers
 * the feed: it waits, unseen, until the sheet or dialog has gone, so the rise is seen (DESIGN.md §7). The entry
 * capture names (`landing`) is then brought into view and focused.
 *
 * Task 4.20 review (D-10, DESIGN.md §7 "Nothing hints at a sealed entry"):
 * - A seal lands only on its sealed card. A feed can still hold the entry whole from before the seal (a save whose
 *   photo failed, a restored draft): that copy is never jumped to or focused, and the landing waits for the card.
 * - A sealed card moves only its star: it fades in at its fixed size, never rises. One capture has just sealed waits
 *   unseen under the sheet, whether the feed draws it for the first time or held it whole before; when the sheet has
 *   gone, capture plays the sealing moment on it (features/lootdrop/sealing.ts, task 4.28), over this fade.
 */
function useArrival(entry: Entry, article: RefObject<HTMLElement | null>): string | undefined {
  const arriving = useArriving(entry.id);
  const landing = useUiStore((s) => (s.landing?.id === entry.id ? s.landing : null));
  // Read only by an entry that arrives or lands (task 4.24 review): subscribed to `captureShown` alone, every entry in
  // the feed was drawn again when capture opened and when it closed after a save, a long task at 4x CPU.
  const covered = useUiStore((s) => (arriving || s.landing?.id === entry.id) && s.captureShown);
  const [waiting, setWaiting] = useState(arriving && covered);
  if (waiting && !covered) setWaiting(false);
  const ready = landing !== null && !covered && (!landing.sealed || entry.isLocked);
  useEffect(() => {
    if (!ready || !landing || !article.current) return;
    useUiStore.getState().clearLanding();
    // One frame later (task 4.24 review, SPRINT_PLAN 4.24 Done when: no long task over 200 ms after Save): land reads
    // the page's layout, and straight after the commit that drew the saved entry the browser had to lay out the whole
    // feed at once inside the same task, 90 ms of it at 4x CPU. After the next paint that layout is done, so the reads
    // cost almost nothing. No clean-up: clearing the landing draws this entry again, and that must not cancel it.
    const target = article.current;
    const { inPlace } = landing;
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (target.isConnected) land(target, inPlace);
      }, 0);
    });
  }, [ready, landing, article]);
  if (waiting || (covered && landing?.sealed && entry.isLocked)) return 'opacity-0';
  if (!arriving) return undefined;
  return entry.isLocked ? 'animate-fade-in' : 'animate-rise-in';
}

/**
 * Memoised (task 4.24 review, SPRINT_PLAN 4.24 Done when: no long task over 200 ms after Save): a save refetches the
 * feed, On this day and the tags, and each answer drew every entry again, with each day line's dates worked out in
 * the user's zone (TZDate), the biggest cost in a CPU profile at 4x. Every prop keeps its identity while nothing about
 * the entry changed: `entry` through structural sharing (with its photos' URLs kept, `keepSignedUrls`), `now` until
 * useNow's next tick, and the rest are strings and booleans. What the entry reads from the UI store (arriving,
 * landing) still draws it again through its own subscriptions.
 */
export const FeedEntry = memo(function FeedEntry({
  entry,
  showDay,
  eagerPhotoId,
  zone,
  now,
}: {
  entry: Entry;
  /** Only the first entry of a day has the day line (DESIGN.md §4 Feed). */
  showDay: boolean;
  /** The one photo on the screen that loads at once, with high priority; every other is lazy (design.md §6). */
  eagerPhotoId: string | null;
  zone: string;
  now: Date;
}) {
  // The entry's dates in words, worked out once per day and minute (task 4.24 review): the UI store draws an arriving
  // entry again three times as it lands, and each draw built the same TZDates again, in the save's longest task.
  const { day, margin, named } = useMemo(
    () => ({
      day: showDay ? dayLabel(entry.entryDate, zone, now) : null,
      margin: showDay ? dayParts(entry.entryDate) : null,
      named: formatDay(entry.entryDate),
    }),
    [entry.entryDate, showDay, zone, now],
  );
  const article = useRef<HTMLElement>(null);
  const arrival = useArrival(entry, article);
  // Task 4.20: focus lands here after a save, so the article is focusable from script (tabIndex -1, never by Tab)
  // and named by its display title and day. A sealed card is named only as one: it has no title to give (D-10).
  const title = entry.isLocked ? null : entryDisplayTitle(entry);
  // Seal as Loot Drop (task 4.21): the panel belongs to the article, not to the menu, because sealing swaps the
  // entry's body (and its menu) for the sealed card while the panel is still on its way out. Mounted on first use.
  const [sealing, setSealing] = useState(false);
  // Until the panel has gone, a card it sealed stays unseen under it; then the panel plays the sealing moment (4.28).
  const [sealAsked, setSealAsked] = useState(false);
  // A Loot Drop that opens while the feed shows it (task 4.28, MO-06, DESIGN.md §7): its card stays a moment longer,
  // over the entry and inert, and fades out as the entry fades in where it was. Only the server's opened entry starts
  // it (`isLocked` turns false), so nothing hints at an opening before it (D-10). An entry first drawn open never does.
  const [cardShown, setCardShown] = useState(entry.isLocked);
  if (entry.isLocked && !cardShown) setCardShown(true);
  const opening = cardShown && !entry.isLocked;
  const card = useRef<HTMLDivElement>(null);
  const opened = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!entry.isLocked) return;
    let stop: (() => void) | undefined;
    let gone = false;
    loadBelow().then(
      ({ follow }) => {
        if (!gone && article.current) stop = follow(article.current);
      },
      () => undefined,
    );
    return () => {
      gone = true;
      stop?.();
    };
  }, [entry.isLocked]);
  // Before the open entry is painted: what follows it slides to its new place in place of dropping there in one frame.
  useLayoutEffect(() => {
    if (!opening || !below || !article.current || !card.current || !opened.current) return;
    const sliding = below.slideBelow(article.current, card.current, opened.current);
    return () => sliding.forEach((animation) => animation.cancel());
  }, [opening]);

  return (
    <article
      ref={article}
      tabIndex={-1}
      data-entry-id={entry.id}
      aria-label={entry.isLocked ? 'Sealed Loot Drop' : title ? `${title}, ${named}` : named}
      // `isolate` (task 4.23): the controls lifted above the title's reach (`relative z-10`, task 4.22) stay inside this
      // entry's own stacking context. Without it a voice note scrolled under the sticky top bar (z-10) and the week
      // line (z-1) was drawn over them, as task 4.23's after screenshots showed.
      className={cn(
        'isolate flex flex-col gap-3 lg:grid lg:feed-grid lg:gap-x-8 lg:gap-y-0',
        arrival,
      )}
    >
      {/* The day: a line above the entry on a phone, the margin beside it on a laptop. One is always hidden. */}
      {day && <p className="text-small font-strong lg:hidden">{day}</p>}
      <div className="hidden lg:flex lg:flex-col lg:items-end">
        {margin && (
          <>
            <span className="text-meta text-ink-2">
              {day === 'Today' || day === 'Yesterday' ? day : margin.weekday}
            </span>
            <span className="font-display text-title">{margin.short}</span>
          </>
        )}
      </div>

      <div className="relative flex min-w-0 flex-col gap-3">
        {cardShown && (
          <div
            // A new element for the leaving card, absolute from its first frame: an element that turns absolute
            // switches scroll anchoring off, and a reader further down the feed would see it jump (task 4.28 review).
            key={opening ? 'leaving' : 'sealed'}
            ref={card}
            inert={opening}
            className={cn(
              opening && 'absolute inset-x-0 top-0 animate-fade-out',
              sealAsked && 'opacity-0',
            )}
          >
            <SealedCard entry={entry} zone={zone} now={now} />
          </div>
        )}
        {!entry.isLocked && (
          <div
            ref={opened}
            className={cn('flex flex-col gap-3', opening && 'entry-opens')}
            onAnimationEnd={() => setCardShown(false)}
          >
            <EntryBody
              entry={entry}
              eagerPhotoId={eagerPhotoId}
              zone={zone}
              onSeal={() => {
                setSealAsked(true);
                setSealing(true);
              }}
            />
          </div>
        )}
      </div>
      {sealAsked && (
        <Suspense fallback={null}>
          <SealFromMenu
            entryId={entry.id}
            open={sealing}
            onOpenChange={setSealing}
            onGone={() => setSealAsked(false)}
            returnFocus={article}
          />
        </Suspense>
      )}
    </article>
  );
});

function EntryBody({
  entry,
  eagerPhotoId,
  zone,
  onSeal,
}: {
  entry: Entry;
  eagerPhotoId: string | null;
  zone: string;
  onSeal: () => void;
}) {
  const photos = entry.media.filter(isImage);
  const notes = entry.media.filter((media) => !isImage(media));
  const caption = hasText(entry.contentJson);
  const navigate = useNavigate();
  const to = `/entries/${entry.id}`;
  const label = mediaLabel(entry);

  return (
    <>
      {photos.length > 0 && (
        <Swipe
          photos={photos}
          eagerPhotoId={eagerPhotoId}
          size="screen"
          // Task 4.22 (UX-04): a tap on a photo opens the entry at that photo; a swipe doesn't (Swipe's onOpen).
          onOpen={(photo) => void navigate(to, { state: { photo } satisfies EntryLinkState })}
        />
      )}

      {/* Task 4.12: the text, with the entry's more-actions menu at its top right (F-09). */}
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* A photo dump's undated photos (D-34, task 4.13). Only on an open entry: a sealed card shows its dates
              and countdown and nothing else (D-10, design.md §5), and its date can't be changed while sealed. */}
          {entry.dateUnknown && (
            <div className={aboveTitleReach}>
              <DateUnknownBadge entry={entry} zone={zone} />
            </div>
          )}
          {/* Task 4.22 (UX-04, FT-13, BM-06): the way into the entry, for a tap and for the keyboard. The title is a
              link in --ink with no underline until hovered (DESIGN.md §4 Feed); an entry with no title and no
              caption has its display title as the link instead (D-24, decision 24). A one-line title is 24 px tall,
              so a see-through ::before reaches 12 px above and below it: 48 px to tap, with nothing moved. */}
          {entry.title && (
            <h3 className="font-display text-title">
              <Link to={to} className={titleLink}>
                {entry.title}
              </Link>
            </h3>
          )}
          {/* Drawn from the JSON as React elements, never as HTML (non-negotiable 6). An untitled entry's caption is
              its display title's line in the feed, so it is the link: named by the display title (its first line,
              D-24), with the caption's own links drawn as text, as a link can't hold another. */}
          {caption &&
            (entry.title ? (
              <RichText document={entry.contentJson} clamp className="text-body" />
            ) : (
              <Link
                to={to}
                aria-label={entryDisplayTitle(entry) ?? undefined}
                className={captionLink}
              >
                <RichText document={entry.contentJson} clamp plainLinks className="text-body" />
              </Link>
            ))}
          {!entry.title && !caption && label && (
            <p className="text-small text-ink-2">
              <Link to={to} className={titleLink}>
                {label}
              </Link>
            </p>
          )}
          {notes.map((note, index) => (
            <div key={note.id} className={aboveTitleReach}>
              <VoiceNote
                src={note.fileUrl}
                seconds={storedSeconds(note)}
                name={
                  notes.length > 1 ? `voice note ${index + 1} of ${notes.length}` : 'voice note'
                }
              />
            </div>
          ))}
          {/* A sealed entry never gets here, and the server sends its soundtrack as null anyway (D-10). */}
          {entry.soundtrack && <SoundtrackPlayer uri={entry.soundtrack} />}
          {entry.tags.length > 0 && (
            // Each tag opens the timeline filtered by it (DESIGN.md §4 Feed; the filter is task 4.11). Every link is
            // at least 44 × 44 px (design.md §9), so a short tag such as "Trip" keeps a blank tail; that is why they
            // are spaced rather than joined by commas as in the mockup.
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
        </div>
        <EntryMenu
          entryId={entry.id}
          name={entryDisplayTitle(entry) ?? formatDay(entry.entryDate, { year: true })}
          onSeal={onSeal}
        />
      </div>
    </>
  );
}

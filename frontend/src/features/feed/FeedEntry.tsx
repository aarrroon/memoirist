import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import type { Entry } from '../../api/feed';
import { RichText } from '../../components/RichText';
import { Swipe } from '../../components/Swipe';
import { VoiceNote } from '../../components/VoiceNote';
import { cn } from '../../lib/cn';
import { isPicture as isImage } from '../../lib/media';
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

// One entry in the feed (tasks 4.4 and 4.5, DESIGN.md §4 Feed, D-41): the day line, the swipe of its photos,
// then 12 px below the title, the caption (three lines, drawn from its TipTap JSON), its voice notes, its soundtrack
// (task 4.15: a placeholder row until Play is tapped, D-35) and its tags.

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
 * - A sealed card moves only its star: it fades in at its fixed size, never rises (the sealing moment's first step,
 *   task 4.28).
 */
function useArrival(entry: Entry, article: RefObject<HTMLElement | null>): string | undefined {
  const arriving = useArriving(entry.id);
  const covered = useUiStore((s) => s.captureShown);
  const landing = useUiStore((s) => (s.landing?.id === entry.id ? s.landing : null));
  const [waiting, setWaiting] = useState(arriving && covered);
  if (waiting && !covered) setWaiting(false);
  const ready = landing !== null && !covered && (!landing.sealed || entry.isLocked);
  useEffect(() => {
    if (!ready || !landing || !article.current) return;
    useUiStore.getState().clearLanding();
    land(article.current, landing.inPlace);
  }, [ready, landing, article]);
  if (!arriving) return undefined;
  if (waiting) return 'opacity-0';
  return entry.isLocked ? 'animate-fade-in' : 'animate-rise-in';
}

export function FeedEntry({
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
  const day = showDay ? dayLabel(entry.entryDate, zone, now) : null;
  const margin = showDay ? dayParts(entry.entryDate) : null;
  const article = useRef<HTMLElement>(null);
  const arrival = useArrival(entry, article);
  // Task 4.20: focus lands here after a save, so the article is focusable from script (tabIndex -1, never by Tab)
  // and named by its display title and day. A sealed card is named only as one: it has no title to give (D-10).
  const title = entry.isLocked ? null : entryDisplayTitle(entry);
  const named = formatDay(entry.entryDate);
  // Seal as Loot Drop (task 4.21): the panel belongs to the article, not to the menu, because sealing swaps the
  // entry's body (and its menu) for the sealed card while the panel is still on its way out. Mounted on first use.
  const [sealing, setSealing] = useState(false);
  const [sealAsked, setSealAsked] = useState(false);

  return (
    <article
      ref={article}
      tabIndex={-1}
      data-entry-id={entry.id}
      aria-label={entry.isLocked ? 'Sealed Loot Drop' : title ? `${title}, ${named}` : named}
      className={cn('flex flex-col gap-3 lg:grid lg:feed-grid lg:gap-x-8 lg:gap-y-0', arrival)}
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

      <div className="flex min-w-0 flex-col gap-3">
        {entry.isLocked ? (
          <SealedCard entry={entry} zone={zone} now={now} />
        ) : (
          <EntryBody
            entry={entry}
            eagerPhotoId={eagerPhotoId}
            zone={zone}
            onSeal={() => {
              setSealAsked(true);
              setSealing(true);
            }}
          />
        )}
      </div>
      {sealAsked && (
        <Suspense fallback={null}>
          <SealFromMenu
            entryId={entry.id}
            open={sealing}
            onOpenChange={setSealing}
            returnFocus={article}
          />
        </Suspense>
      )}
    </article>
  );
}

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

  return (
    <>
      {photos.length > 0 && <Swipe photos={photos} eagerPhotoId={eagerPhotoId} size="screen" />}

      {/* Task 4.12: the text, with the entry's more-actions menu at its top right (F-09). */}
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* A photo dump's undated photos (D-34, task 4.13). Only on an open entry: a sealed card shows its dates
              and countdown and nothing else (D-10, design.md §5), and its date can't be changed while sealed. */}
          {entry.dateUnknown && <DateUnknownBadge entry={entry} zone={zone} />}
          {entry.title && <h3 className="font-display text-title">{entry.title}</h3>}
          {/* Drawn from the JSON as React elements, never as HTML (non-negotiable 6). */}
          {caption && <RichText document={entry.contentJson} clamp className="text-body" />}
          {!entry.title && !caption && mediaLabel(entry) && (
            <p className="text-small text-ink-2">{mediaLabel(entry)}</p>
          )}
          {notes.map((note, index) => (
            <VoiceNote
              key={note.id}
              src={note.fileUrl}
              name={notes.length > 1 ? `voice note ${index + 1} of ${notes.length}` : 'voice note'}
            />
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
                    className="inline-flex min-h-11 min-w-11 items-center"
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

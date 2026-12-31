import { useCallback, useDeferredValue, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useEras } from '../../api/eras';
import { useFeed, type Media, type Week } from '../../api/feed';
import { problemMessage } from '../../api/problem';
import { useMarkSeen, useOpened } from '../../api/lootDrops';
import { useOnThisDay } from '../../api/onThisDay';
import { useMe } from '../../api/users';
import { LoadError, RetryButton } from '../../components/LoadState';
import { Page } from '../../components/Page';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/cn';
import { markArriving } from '../../lib/motion';
import { todayIn } from '../../lib/time';
import { useOutline } from '../../lib/useDelayed';
import { useNow } from '../../lib/useNow';
import { OPENED_ROW, OpenedRow } from '../lootdrop/OpenedRow';
import { useUnlockWatch } from '../lootdrop/useUnlockWatch';
import { holdsLootDrop, useFirstLetterDone } from '../../lib/firstLetter';
import { FeedEmpty, FeedLoading, FirstLetter } from './FeedStates';
import { groupFeed, type FeedSection } from './grouping';
import { OnThisDay } from './OnThisDay';
import { WeekSection } from './WeekSection';

/** Task 4.28: an Opened row that appears while the feed is on screen rises in. One function for useUnlockWatch's timer. */
const openedRowArrives = () => markArriving(OPENED_ROW);

// The Journal, at / (task 4.4, DESIGN.md §4 Feed and §6, F-08): the user's weeks, newest first, filed under their
// Eras (D-22), loaded a page at a time as the reader nears the end. The moon line above names the day, so the
// heading is for screen readers only. The Opened row (task 4.8) sits at the top while a Loot Drop has just opened;
// On this day (task 4.14) takes that place otherwise, and moves below the first entry while the Opened row shows
// (D-41), so the first screen keeps its budget (design.md §3).
export function FeedPage() {
  const me = useMe();
  const feed = useFeed();
  const opened = useOpened();
  // The dismiss lives here, not in OpenedRow: dismissing the only row takes it out of the cache at once, so the row
  // unmounts, and a failed dismiss that puts it back must still say why (task 4.8; found at the 4.26 merge).
  const markSeen = useMarkSeen();
  const onThisDay = useOnThisDay();
  // Covers come from GET /eras: a week's own `eras` carry none (API_CONTRACT, Eras). Until they arrive, and for an
  // Era whose cover is hidden (its entry sealed or in Recently deleted, D-36), the line shows the initial in the
  // same 32 px tile, so nothing moves when a cover appears.
  const eras = useEras();
  const now = useNow();
  const letterDone = useFirstLetterDone();
  const covers = useMemo(
    () =>
      new Map<string, Media>(
        (eras.data ?? []).flatMap((era) => (era.cover ? [[era.id, era.cover] as const] : [])),
      ),
    [eras.data],
  );

  const latest = useMemo(() => feed.data?.pages.flatMap((page) => page.items) ?? [], [feed.data]);
  const weeks = useShownWeeks(latest);
  const groups = useMemo(() => groupFeed(weeks), [weeks]);
  const eagerPhotoId = useMemo(() => firstPhotoId(weeks), [weeks]);
  const sealed = useMemo(
    () => weeks.flatMap((week) => week.entries.filter((entry) => entry.isLocked)),
    [weeks],
  );
  // A sealed card on screen turns into its entry, and the Opened row appears, when it opens (F-07).
  useUnlockWatch(sealed, now, openedRowArrives);
  const { fetchNextPage } = feed;
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage]);

  // The Opened row is waited for too (a failure counts as nothing to show), so it never pushes the feed down after
  // the first paint: layout shift stays at 0.1 or less (design.md §6).
  // On this day is waited for in the same way: it sits above the first photo, so arriving late would push it down.
  const waiting = !feed.data || !me.data || opened.isPending || onThisDay.isPending;
  // Every date needs the user's timezone (non-negotiable 2), so the feed waits for both. The error screen is only for
  // when nothing could be shown: a failed next page, or a failed refetch in the background, keeps the weeks already on
  // screen (FeedFoot).
  const failed = waiting && (feed.isError || me.isError);
  // Task 4.25 (REVIEW.md #34, MO-11): the content fades in over the outline, only if the outline was drawn.
  const outline = useOutline(waiting && !failed);

  let body;
  if (failed) {
    // The one *Can't reach memoirist* block (task 4.25): its *Try again* refetches whichever of the two failed.
    body = (
      <div className="pt-8">
        <LoadError error={feed.error ?? me.error} />
      </div>
    );
  } else if (!feed.data || !me.data || opened.isPending || onThisDay.isPending) {
    // `waiting` again, spelled out so TypeScript knows the data is there below.
    body = <FeedLoading show={outline.show} />;
  } else if (weeks.length === 0) {
    body = (
      <div className={outline.reveal}>
        <FeedEmpty zone={me.data.timezone} now={now} />
      </div>
    );
  } else {
    const hasOpened = (opened.data?.length ?? 0) > 0;
    const memories = onThisDay.data && onThisDay.data.length > 0 && (
      <OnThisDay rows={onThisDay.data} today={todayIn(me.data.timezone, now)} />
    );
    const firstWeekId = weeks[0]?.id;
    const firstEntryId = weeks[0]?.entries[0]?.id;
    // Task 4.22 (FT-07, decision 14): the first letter stays below the first entry until it is written or skipped.
    // Task 4.25 (the user's answer, 2026-12-08): and never once the journal holds a sealed or opened Loot Drop, read
    // from the sealed cards and opened entries loaded here and the Opened row (lib/firstLetter.ts, D-10).
    // Skip removes the button pressed, so focus goes to the entry just above it, without scrolling the reader away.
    const offerLetter =
      !letterDone &&
      !holdsLootDrop(
        weeks.flatMap((week) => week.entries),
        opened.data?.length ?? 0,
      );
    const letter = offerLetter && (
      <FirstLetter
        zone={me.data.timezone}
        now={now}
        onSkip={() =>
          document
            .querySelector<HTMLElement>(`[data-entry-id="${firstEntryId}"]`)
            ?.focus({ preventScroll: true })
        }
      />
    );
    // Below the first entry: On this day while the Opened row has its place (D-41), then the letter.
    const afterFirstEntry =
      hasOpened && memories && letter ? (
        <>
          {memories}
          <hr className="-mx-4 border-line md:mx-0" />
          {letter}
        </>
      ) : (
        (hasOpened && memories) || letter || null
      );
    body = (
      <div className={cn('flex flex-col gap-8', outline.reveal)}>
        {hasOpened ? (
          <OpenedRow rows={opened.data ?? []} alone={!memories} markSeen={markSeen} />
        ) : (
          memories
        )}
        {groups.map((group) => (
          <section
            key={group.key}
            aria-label={group.era ? group.era.title : 'Weeks in no Era'}
            className="flex flex-col gap-8"
          >
            {group.sections.map((section) => (
              <Section
                key={section.weeks[0]?.week.id}
                section={section}
                outer={group.era?.title ?? null}
              >
                {section.weeks.map((placed) => (
                  <WeekSection
                    key={placed.week.id}
                    placed={placed}
                    eagerPhotoId={eagerPhotoId}
                    cover={placed.home ? (covers.get(placed.home.id) ?? null) : null}
                    afterFirstEntry={placed.week.id === firstWeekId ? afterFirstEntry : null}
                    zone={me.data.timezone}
                    now={now}
                  />
                ))}
              </Section>
            ))}
          </section>
        ))}
        <FeedFoot
          hasNextPage={feed.hasNextPage}
          isFetchingNextPage={feed.isFetchingNextPage}
          failed={feed.isFetchNextPageError}
          error={feed.error}
          fetchNextPage={loadMore}
        />
      </div>
    );
  }

  return (
    <Page title="Journal" hideTitle>
      {body}
    </Page>
  );
}

/**
 * The weeks the feed draws (task 4.24 review, SPRINT_PLAN 4.24 Done when: no long task over 200 ms after Save). A
 * query's new answer is drawn at once and in one piece (TanStack Query reads it through useSyncExternalStore), so the
 * refetch after a save drew the feed, the new entry and its swipe in one task of 300 to 400 ms at 4x CPU. Deferred,
 * the new weeks are drawn as a transition, which React splits into short pieces and sets aside for a tap or a key.
 *
 * Drawn at once, as before, in three cases:
 * - nothing was shown yet: the first answer never waits behind *Write your first entry* (FeedEmpty);
 * - the new answer seals an entry the feed still shows whole, so a sealed Loot Drop's content is never on screen
 *   after the seal (D-10). Capture's seal waits for that draw before it closes;
 * - the new answer leaves out an entry the feed still shows (a delete, an erase): its card goes with its ⋯ button,
 *   and the delete question's focus return (DeleteEntryDialog, decision 15) has to see it gone in the same turn, or
 *   focus fell to <body> once the deferred draw took the card away later (Undo.test.tsx).
 */
function useShownWeeks(latest: readonly Week[]): readonly Week[] {
  const deferred = useDeferredValue(latest);
  if (
    deferred === latest ||
    deferred.length === 0 ||
    sealsAnyShown(deferred, latest) ||
    leavesOutAnyShown(deferred, latest)
  )
    return latest;
  return deferred;
}

/** Whether `latest` no longer holds an entry that `shown` holds. */
function leavesOutAnyShown(shown: readonly Week[], latest: readonly Week[]): boolean {
  const kept = new Set(latest.flatMap((week) => week.entries.map((entry) => entry.id)));
  return shown.some((week) => week.entries.some((entry) => !kept.has(entry.id)));
}

/** Whether `latest` holds sealed an entry that `shown` still holds whole. */
function sealsAnyShown(shown: readonly Week[], latest: readonly Week[]): boolean {
  const sealed = new Set(
    latest.flatMap((week) =>
      week.entries.filter((entry) => entry.isLocked).map((entry) => entry.id),
    ),
  );
  return shown.some((week) =>
    week.entries.some((entry) => !entry.isLocked && sealed.has(entry.id)),
  );
}

/** Weeks nested in a smaller Era (a trip inside "Uni Days", D-22) are their own section, one level deep. */
function Section({
  section,
  outer,
  children,
}: {
  section: FeedSection;
  outer: string | null;
  children: ReactNode;
}) {
  if (!section.nested) return <>{children}</>;
  return (
    <section
      aria-label={outer ? `${section.nested.title}, inside ${outer}` : section.nested.title}
      className="flex flex-col gap-8"
    >
      {children}
    </section>
  );
}

/**
 * The first photo in the feed: the only one that loads at once (design.md §6). Only from the first two entries,
 * which are what the first screen can hold (task 4.22): below a text entry, the first letter's card or the On this
 * day row, a later entry's photo starts past the first screen, and loading it at once with high priority would only
 * slow what is on screen. A lazy photo that turns out to be on screen still loads as soon as it is laid out.
 */
function firstPhotoId(weeks: readonly Week[]): string | null {
  const firstTwo = weeks.flatMap((week) => week.entries).slice(0, 2);
  for (const entry of firstTwo) {
    const photo = entry.media.find((media) => media.mediaType.startsWith('image/'));
    if (photo) return photo.id;
  }
  return null;
}

/**
 * The foot of the feed (F-08): it asks for the next page when it comes within a screen of view, so scrolling
 * rarely meets the end; a keyboard or a browser without IntersectionObserver uses the button. A failed page keeps
 * the weeks already loaded and offers *Try again* here.
 */
function FeedFoot({
  hasNextPage,
  isFetchingNextPage,
  failed,
  error,
  fetchNextPage,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  failed: boolean;
  error: Error | null;
  fetchNextPage: () => void;
}) {
  const foot = useRef<HTMLDivElement>(null);
  const wanted = hasNextPage && !isFetchingNextPage && !failed;

  useEffect(() => {
    const node = foot.current;
    if (!wanted || !node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (records) => {
        if (records.some((record) => record.isIntersecting)) fetchNextPage();
      },
      { rootMargin: '100% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [wanted, fetchNextPage]);

  if (failed) {
    return (
      <div role="alert" className="flex flex-col items-start gap-4">
        <p className="text-body text-ink-2">{problemMessage(error)}</p>
        <RetryButton variant="secondary" onRetry={fetchNextPage}>
          Try again
        </RetryButton>
      </div>
    );
  }
  if (isFetchingNextPage) {
    return (
      <p role="status" className="flex min-h-11 items-center text-small text-ink-2">
        Loading earlier weeks…
      </p>
    );
  }
  if (!hasNextPage) return null;
  return (
    <div ref={foot}>
      <Button variant="quiet" onClick={fetchNextPage}>
        Show earlier weeks
      </Button>
    </div>
  );
}

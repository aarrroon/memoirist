import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { leave } from '../lib/motion';
import { notify } from '../lib/notify';
import { api } from './client';
import { getEntry, type Entry } from './entries';
import type { FeedPage } from './feed';
import { ApiProblem, unwrap } from './problem';
import { queryKeys } from './queryKeys';
import type { components } from './schema';

// Loot Drops (task 4.8, D-10, D-23): sealing, one entry read whole or redacted, the Opened strip and its seen mark.
// The server decides what a sealed entry may show (EntryMapper); the client only ever draws what comes back.

/** A row of the Opened strip: every row is open, so whole (API_CONTRACT §Entries, The Opened strip). */
export type EntrySummary = components['schemas']['EntrySummaryResponse'];

/**
 * POST /entries/{id}/seal with the opening instant (09:00 on the chosen day in the user's zone, time.ts
 * unlockInstant). On a sealed entry it can only move later; an earlier one is 409 entry-sealed.
 */
export async function sealEntry(entryId: string, unlockDate: string): Promise<Entry> {
  return unwrap(
    await api.POST('/api/v1/entries/{entryId}/seal', {
      params: { path: { entryId } },
      body: { unlockDate },
    }),
  );
}

/** POST /entries/{id}/mark-seen: takes an opened Loot Drop out of the Opened strip. Safe to repeat. */
export async function markSeen(entryId: string): Promise<void> {
  unwrap(await api.POST('/api/v1/entries/{entryId}/mark-seen', { params: { path: { entryId } } }));
}

/** One entry: whole, or redacted while it is a sealed Loot Drop (GET /entries/{id}). */
export function useEntry(entryId: string) {
  return useQuery({
    queryKey: queryKeys.entry(entryId),
    queryFn: ({ signal }) => getEntry(entryId, signal),
  });
}

/**
 * The replies to an opened Loot Drop (task 4.16, D-33), read one by one from its `replyIds` (oldest first) under each
 * entry's own key, so a reply opened afterwards is already in the cache. A reply sealed since is left out: a sealed
 * entry is never listed by name (D-10). `pending` counts the ones still on their way, so the list keeps their space.
 */
export function useReplies(ids: readonly string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: queryKeys.entry(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => getEntry(id, signal),
    })),
    combine: (results) => ({
      replies: results.flatMap((result) =>
        result.data && !result.data.isLocked ? [result.data] : [],
      ),
      pending: results.filter((result) => result.isPending).length,
    }),
  });
}

/** The Opened strip's Loot Drops (GET /entries/opened): opened and not yet seen, the newest first, at most 20. */
export function useOpened() {
  return useQuery({
    queryKey: queryKeys.opened(),
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/entries/opened', { signal })),
  });
}

/**
 * Seals an entry or extends its seal. Afterwards the feed, the entry and the Opened strip are read again: the entry
 * is now redacted everywhere, and a Loot Drop sealed again leaves the strip (API_CONTRACT, Coming back).
 */
export function useSeal(entryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (unlockDate: string) => sealEntry(entryId, unlockDate),
    onSuccess: (sealed) => afterSeal(queryClient, sealed),
  });
}

/**
 * What every seal does to the cache, from the Loot Drop page or from capture (D-10). The server's redacted answer
 * replaces any whole copy of the entry under queryKeys.entry: capture reads the whole entry back when it restores a
 * saved draft or loads the latest version, and with a 30-minute staleTime that copy would otherwise be shown on the
 * Loot Drop page without a refetch. Then the feed, the weeks (a week page lists the entry's bar) and the Opened
 * strip are read again.
 */
export async function afterSeal(queryClient: QueryClient, sealed: Entry): Promise<void> {
  queryClient.setQueryData(queryKeys.entry(sealed.id), sealed);
  await Promise.all([
    dropAndRefetch(queryClient, queryKeys.feed()),
    dropAndRefetch(queryClient, queryKeys.onThisDay()),
    dropAndRefetch(queryClient, queryKeys.weeks()),
    // Task 4.11: a cached Timeline row still holds the entry's title and tags until it is read again (D-10).
    dropAndRefetch(queryClient, queryKeys.timelines()),
    queryClient.invalidateQueries({ queryKey: queryKeys.opened() }),
  ]);
}

/**
 * Review fix (task 4.10, D-10): invalidating alone only marks a page that is off screen as stale, and going back to
 * it draws the cached copy (the entry whole) until the refetch lands. So the copies no page is watching are dropped:
 * going back shows the loading state, then the server's answer. A page on screen keeps its data and refetches.
 */
export function dropAndRefetch(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
): Promise<void> {
  queryClient.removeQueries({ queryKey, type: 'inactive' });
  return queryClient.invalidateQueries({ queryKey });
}

/**
 * Marks an opened Loot Drop seen: its *Opened* row is dismissed, or the user opened it (D-10). The row goes at once,
 * before the server answers, and comes back if the request fails.
 */
export function useMarkSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entryId: string) => markSeen(entryId),
    // TODO(human) PRACTICE: Make the dismiss optimistic. onMutate runs before the request: stop any refetch of the
    // Opened strip that is under way, remember the list as it is, take this entry out of the cached list, and
    // return what onError needs to put it back. onError restores it; onSettled reads the strip again either way.
    // Hint: cancelQueries first, or a refetch that started before the click can land afterwards and bring the row
    // back. getQueryData / setQueryData work on queryKeys.opened(); the cache may be empty (undefined), so don't
    // write a list where there was none. What onMutate returns arrives as onError's third argument.
    // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
    onMutate: async (entryId: string) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.opened() });
      const previous = queryClient.getQueryData<EntrySummary[]>(queryKeys.opened());
      if (previous) {
        queryClient.setQueryData<EntrySummary[]>(
          queryKeys.opened(),
          previous.filter((row) => row.id !== entryId),
        );
      }
      return { previous };
    },
    onError: (_error, _entryId, context) => {
      if (context?.previous) queryClient.setQueryData(queryKeys.opened(), context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.opened() }),
    // └── END ANSWER ▲ ──
  });
}

/**
 * Takes a deleted entry out of the feed's cached pages, and a week it was the last entry of (D-30): the commit of the
 * leaving motion (lib/motion.ts leave(), DESIGN.md §7 "the cache drops it after"). A patch on purpose, so the card
 * is gone the moment its gap has closed (or at once under reduced motion) rather than when the refetch lands; the
 * refetch that follows still has the last word.
 */
function dropFromFeed(queryClient: QueryClient, entryId: string): void {
  queryClient.setQueryData<InfiniteData<FeedPage>>(queryKeys.feed(), (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items
              .map((week) => ({
                ...week,
                entries: week.entries.filter((entry) => entry.id !== entryId),
              }))
              .filter((week) => week.entries.length > 0),
          })),
        }
      : data,
  );
}

/**
 * Whether the server erased this entry at once instead of moving it to Recently deleted: one with no title, no words in
 * its caption and no photo or voice note has nothing to bring back (D-30, EntryService.isEmpty), such as one whose
 * uploads all failed (D-23). Read from the cached entry or the feed card. A sealed Loot Drop's content is hidden from
 * the browser (D-10), so it never counts as empty here; an entry not in the cache doesn't either, and keeps its Undo.
 */
function wasEmpty(queryClient: QueryClient, entryId: string): boolean {
  const cached =
    queryClient.getQueryData<Entry>(queryKeys.entry(entryId)) ??
    queryClient
      .getQueryData<InfiniteData<FeedPage>>(queryKeys.feed())
      ?.pages.flatMap((page) => page.items)
      .flatMap((week) => week.entries)
      .find((entry) => entry.id === entryId);
  if (!cached || cached.isLocked) return false;
  return cached.title == null && !cached.contentText?.trim() && cached.media.length === 0;
}

/** Every screen a delete changes, read again: the entry left for Recently deleted (D-30). */
function refreshAfterDelete(queryClient: QueryClient): Promise<unknown> {
  // The week page lists the entry too, so a cached week or feed page is dropped and read again, never drawn with the
  // deleted entry first.
  return Promise.all([
    dropAndRefetch(queryClient, queryKeys.feed()),
    dropAndRefetch(queryClient, queryKeys.onThisDay()),
    dropAndRefetch(queryClient, queryKeys.weeks()),
    dropAndRefetch(queryClient, queryKeys.timelines()),
    queryClient.invalidateQueries({ queryKey: queryKeys.opened() }),
    // Task 4.12: it now waits in Recently deleted (the list and the count on You), and it leaves its tags' counts
    // and its Era's weeks (D-30).
    queryClient.invalidateQueries({ queryKey: queryKeys.deleted() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tags() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.eras() }),
  ]);
}

/**
 * DELETE /entries/{id}: moves the entry to Recently deleted for 30 days (D-30). A Loot Drop can always be deleted, and
 * it stays sealed there (D-10). Used by the Loot Drop page (task 4.8), the feed's and the entry's Delete (task 4.12).
 *
 * Task 4.23 (decision 20, REVIEW.md #8): once the server has it, a toast says "Moved to Recently deleted" with *Undo*.
 * `leaving` is the feed's card: it fades and its gap closes (leave()), then the cache drops it. The mutation settles
 * as soon as the server answers, so the question closes at once; the motion and the refetches run on behind it, and
 * nothing waits for an animation (DESIGN.md §7).
 */
export function useDeleteEntry(
  entryId: string,
  { leaving }: { leaving?: () => HTMLElement | null } = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      unwrap(await api.DELETE('/api/v1/entries/{entryId}', { params: { path: { entryId } } })),
    onSuccess: () => {
      // Read before the entry leaves the cache: an empty entry was erased at once, not moved (D-30).
      const erased = wasEmpty(queryClient, entryId);
      queryClient.removeQueries({ queryKey: queryKeys.entry(entryId) });
      if (erased) {
        notify('Deleted.');
      } else {
        notify('Moved to Recently deleted', {
          action: {
            label: 'Undo',
            // Loaded on the tap: Recently deleted's code stays out of the feed's first JavaScript (design.md §6).
            onClick: () =>
              void import('./deleted').then(({ undoDelete }) => undoDelete(queryClient, entryId)),
          },
        });
      }
      void leave(leaving?.() ?? null, () => dropFromFeed(queryClient, entryId)).then(() =>
        refreshAfterDelete(queryClient),
      );
    },
    // A 404 means another tab or device deleted or erased it first (F-09 edge case): read the screens again so the
    // stale card leaves, as restore and erase do for their list (4.12 review).
    onError: async (error) => {
      if (!(error instanceof ApiProblem) || error.status !== 404) return;
      await Promise.all([
        dropAndRefetch(queryClient, queryKeys.feed()),
        dropAndRefetch(queryClient, queryKeys.onThisDay()),
        dropAndRefetch(queryClient, queryKeys.weeks()),
        dropAndRefetch(queryClient, queryKeys.timelines()),
        queryClient.invalidateQueries({ queryKey: queryKeys.deleted() }),
      ]);
    },
  });
}

import {
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { notify } from '../lib/notify';
import { leave } from '../lib/play';
import { api } from './client';
import type { Entry } from './entries';
import type { FeedPage } from './feed';
import { dropAndRefetch } from './lootDrops';
import { ApiProblem, unwrap } from './problem';
import { queryKeys } from './queryKeys';

// Deleting an entry (tasks 4.8, 4.12 and 4.23). Out of lootDrops.ts since task 4.28: only the delete question uses it,
// and the feed loads that question on the first Delete, so this loads with it and not with the feed (design.md §6).

/**
 * Takes a deleted entry out of the feed's cached pages, and a week it was the last entry of (D-30): the commit of the
 * leaving motion (lib/play.ts leave(), DESIGN.md §7 "the cache drops it after"). A patch on purpose, so the card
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

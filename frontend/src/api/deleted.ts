import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { markArriving } from '../lib/motion';
import { notify } from '../lib/notify';
import { useUiStore } from '../stores/ui';
import { api } from './client';
import type { Entry } from './entries';
import { dropAndRefetch } from './lootDrops';
import { problemMessage, unwrap } from './problem';
import { queryKeys } from './queryKeys';
import type { components } from './schema';

// Recently deleted (task 4.12, D-30, F-18): the list, its count on You, and the two ways out of it, restore and
// erase. Only these three calls can see an entry in Recently deleted; every other one answers 404 for it
// (API_CONTRACT §Entries, Recently deleted). The server redacts a sealed row (D-10); the client draws what comes back.

export type DeletedRow = components['schemas']['EntrySummaryResponse'];
export type DeletedPage = components['schemas']['PageResponseEntrySummaryResponse'];

/** Rows per request. GET /entries/deleted takes 1 to 50 and answers 400 above that, never a clamp (D-42). */
export const DELETED_PAGE_SIZE = 50;

/** The list, the most recently deleted first, as an infinite query (the paging rules are the Timeline's, task 4.11). */
export const deletedQuery = () =>
  infiniteQueryOptions({
    queryKey: queryKeys.deletedList(),
    queryFn: async ({ pageParam, signal }) =>
      unwrap(
        await api.GET('/api/v1/entries/deleted', {
          params: { query: { page: pageParam, size: DELETED_PAGE_SIZE } },
          signal,
        }),
      ),
    initialPageParam: 0,
    getNextPageParam: (lastPage: DeletedPage) =>
      lastPage.page + 1 < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });

export function useRecentlyDeleted() {
  return useInfiniteQuery(deletedQuery());
}

/**
 * How many entries wait in Recently deleted, for the row on You (DESIGN.md §6). One row is asked for and only
 * `totalItems` is read, so You never loads the list itself.
 */
export function useDeletedCount() {
  return useQuery({
    queryKey: queryKeys.deletedCount(),
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/api/v1/entries/deleted', {
          params: { query: { page: 0, size: 1 } },
          signal,
        }),
      ).totalItems,
  });
}

/**
 * POST /entries/{id}/restore. The entry goes back to its week with its media, tags and seal as they were, and its
 * version goes up by one (API_CONTRACT). The answer is the entry as the mapper shows it now: whole, or redacted while
 * it is still a sealed Loot Drop.
 */
/**
 * Takes a row out of the cached list (task 4.23): the commit of its leaving motion (leave(), DESIGN.md §7), so the row
 * is gone the moment its gap has closed. The refetch that follows has the last word.
 */
export function dropDeletedRow(queryClient: QueryClient, entryId: string): void {
  queryClient.setQueryData<InfiniteData<DeletedPage>>(queryKeys.deletedList(), (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.filter((row) => row.id !== entryId),
          })),
        }
      : data,
  );
}

async function restoreEntry(entryId: string): Promise<Entry> {
  return unwrap(
    await api.POST('/api/v1/entries/{entryId}/restore', { params: { path: { entryId } } }),
  );
}

/** After a restore, from Recently deleted or from the delete toast's Undo (task 4.23). */
export async function afterRestore(queryClient: QueryClient, restored: Entry): Promise<void> {
  // TODO(human) PRACTICE: After a restore, which cached screens are now wrong, and how is each put right?
  // The entry is back in the feed, its week page, the Timeline, its tags' counts, its Era's weeks, maybe the
  // Opened strip (an opened Loot Drop never marked seen), and it has left Recently deleted (list and count).
  // Hint: the server's answer is the entry as it should now be shown (whole, or redacted if still sealed), so it
  // can go straight into queryKeys.entry. A copy a page is not watching must not be drawn before the refetch
  // (dropAndRefetch, the 4.10 review fix); one key family each, never one entry's key by hand per screen.
  // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
  queryClient.setQueryData(queryKeys.entry(restored.id), restored);
  await Promise.all([
    dropAndRefetch(queryClient, queryKeys.feed()),
    dropAndRefetch(queryClient, queryKeys.onThisDay()),
    dropAndRefetch(queryClient, queryKeys.weeks()),
    dropAndRefetch(queryClient, queryKeys.timelines()),
    queryClient.invalidateQueries({ queryKey: queryKeys.opened() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tags() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.eras() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.deleted() }),
  ]);
  // └── END ANSWER ▲ ──
}

/**
 * The delete toast's *Undo* (task 4.23, decision 20): POST /entries/{id}/restore, the endpoint Recently deleted
 * already uses (D-30), so it adds no feature. The entry rises back into the feed, and the shell's live region says so.
 * Loaded only when Undo is pressed (deleteEntry.ts useDeleteEntry).
 */
export async function undoDelete(queryClient: QueryClient, entryId: string): Promise<void> {
  // TODO(human) PRACTICE: Write Undo for a delete. Restore the entry on the server, then make it rise back into the
  // feed, refresh every screen a restore changes, and tell a screen-reader user it is back. If the restore fails
  // (another device erased it), say so in a toast instead.
  // Hint: mark it arriving *before* the refetch draws it (markArriving), or it appears without its rise-in. The
  // cache work after a restore already exists (afterRestore). The toast's button has gone, so the words go to the
  // shell's polite live region (useUiStore's announce), not to focus. problemMessage(error) has the words for a
  // failure; never show the server's own text.
  // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
  try {
    const restored = await restoreEntry(entryId);
    markArriving(restored.id);
    await afterRestore(queryClient, restored);
    useUiStore.getState().announce('Restored');
  } catch (error) {
    // The entry is still in Recently deleted (or was erased elsewhere): read the list again so it is right there.
    void queryClient.invalidateQueries({ queryKey: queryKeys.deleted() });
    notify(problemMessage(error));
  }
  // └── END ANSWER ▲ ──
}

/**
 * Restore from Recently deleted (task 4.12). `leaving` (task 4.23): the screen takes the row out first, with leave(),
 * once the server has answered and before the list is read again, so the row fades and its gap closes rather than
 * vanishing when the refetch lands (DESIGN.md §7).
 */
export function useRestoreEntry({
  leaving,
}: { leaving?: (restored: Entry) => Promise<void> } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: restoreEntry,
    onSuccess: async (restored) => {
      await leaving?.(restored);
      await afterRestore(queryClient, restored);
    },
    // A 404 means another tab or device restored or erased it first: read the list again so the row goes.
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.deleted() }),
  });
}

/**
 * POST /entries/{id}/erase: gone at once with its media files, and it can't be undone (D-30). Nothing outside
 * Recently deleted showed it, except that an Era whose cover was one of its photos loses that cover (ON DELETE SET
 * NULL), so the Eras are read again too.
 */
export function useEraseEntry({ leaving }: { leaving?: (entryId: string) => Promise<void> } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entryId: string): Promise<void> => {
      unwrap(await api.POST('/api/v1/entries/{entryId}/erase', { params: { path: { entryId } } }));
    },
    onSuccess: async (_nothing, entryId) => {
      // Task 4.23: the row leaves first (leave()), then the list is read again, as for a restore.
      await leaving?.(entryId);
      queryClient.removeQueries({ queryKey: queryKeys.entry(entryId) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.deleted() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.eras() }),
      ]);
    },
    // A 404 means another tab or device restored or erased it first: read the list again so the row goes.
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.deleted() }),
  });
}

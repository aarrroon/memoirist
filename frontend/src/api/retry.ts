import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

// *Try again* on a screen that couldn't load (task 4.25, REVIEW.md #32, UX-12, F-14). A screen often reads more than
// one query: the Timeline reads its list and the user (for the timezone), a week its log and the user. Offline, both
// fail. Before this task each screen's button refetched the query it happened to name, so the Timeline needed two
// presses: the first brought the list back and the user's error kept the block up. Now the button asks the cache
// itself for every query on screen that failed, so no screen has to list its queries, and one press is enough.

/**
 * Refetches every failed query that a mounted component is using, all at once, and resolves when they have settled.
 * Queries nobody on screen uses are left alone: they fetch again when a screen needs them.
 */
export function retryFailed(queryClient: QueryClient): Promise<void> {
  // TODO(human) PRACTICE: Refetch every query that is on screen and failed, with one call on the QueryClient.
  // Hint: refetchQueries(filters) takes `type` ('active' means a mounted component observes it) and a
  //   `predicate(query)` that sees query.state. Leave out queries no screen uses, and ones that didn't fail: a press
  //   must not reload a list the user is reading. The promise doesn't reject when a refetch fails (TanStack Query 5).
  // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
  return queryClient.refetchQueries({
    type: 'active',
    predicate: (query) => query.state.status === 'error',
  });
  // └── END ANSWER ▲ ──
}

/** `retryFailed` for this app's QueryClient, as a stable callback for a button. */
export function useRetryFailed(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => void retryFailed(queryClient), [queryClient]);
}

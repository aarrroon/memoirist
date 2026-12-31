import {
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type { Media } from './feed';
import { api } from './client';
import { unwrap } from './problem';
import { queryKeys } from './queryKeys';
import type { components } from './schema';
import { weekQuery } from './weeks';

export type Era = components['schemas']['EraResponse'];
export type EraDetail = components['schemas']['EraDetailResponse'];
export type EraWeek = components['schemas']['EraWeekResponse'];

/** What the Era form edits (task 4.9; the cover since task 4.14, the soundtrack since task 4.15). */
export interface EraFields {
  title: string;
  description: string;
  startDate: string;
  /** null: the Era is still going. */
  endDate: string | null;
  pinnedInFeed: boolean;
  /**
   * The cover photo's id, or null for none (task 4.14, D-36). Null is sent as a field left out: the server removes a
   * visible cover then, and keeps a hidden one (its entry sealed or in Recently deleted), whose id the client was
   * never told. Only an edit has it; a new Era has no photos of its own to choose from yet.
   */
  coverMediaId?: string | null;
  /** A Spotify URI, or null for none (D-35). Sent on every PUT: one left out is cleared (D-26). */
  soundtrack: string | null;
}

// The user's Eras, latest start first (GET /eras), and one Era with its weeks (GET /eras/{id}, D-22). An Era is
// only its dates, so the server works out its weeks on every read: nothing here caches which weeks it holds.
export const erasQuery = () =>
  queryOptions({
    queryKey: queryKeys.eras(),
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/eras', { signal })),
  });

export const eraQuery = (eraId: string) =>
  queryOptions({
    queryKey: queryKeys.era(eraId),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET('/api/v1/eras/{eraId}', { params: { path: { eraId } }, signal })),
  });

export function useEras() {
  return useQuery(erasQuery());
}

export function useEra(eraId: string) {
  return useQuery(eraQuery(eraId));
}

/** The body of a POST or PUT from the form's fields. Blank text is left out, which the server reads as none. */
function body(fields: EraFields) {
  const description = fields.description.trim();
  return {
    title: fields.title.trim(),
    ...(description ? { description } : {}),
    startDate: fields.startDate,
    ...(fields.endDate ? { endDate: fields.endDate } : {}),
    pinnedInFeed: fields.pinnedInFeed,
    ...(fields.coverMediaId ? { coverMediaId: fields.coverMediaId } : {}),
    ...(fields.soundtrack ? { soundtrack: fields.soundtrack } : {}),
  };
}

/**
 * An Era's dates decide which weeks it holds and its pin decides which Era a shared week sits under (D-22), so
 * every change refetches the Eras and the feed: the feed regroups from the server's answer, never from a guess here.
 */
function useInvalidateEras() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.eras() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.feed() }),
      // A week page names its Eras and links to them (task 4.10).
      queryClient.invalidateQueries({ queryKey: queryKeys.weeks() }),
    ]);
}

export function useCreateEra() {
  const invalidate = useInvalidateEras();
  return useMutation({
    // A client id makes a retried create safe: the server answers 200 with the Era it already has (D-12).
    mutationFn: async (fields: EraFields) =>
      unwrap(
        await api.POST('/api/v1/eras', { body: { id: crypto.randomUUID(), ...body(fields) } }),
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateEra(era: Era | EraDetail) {
  const invalidate = useInvalidateEras();
  return useMutation({
    // PUT is a full replace (D-26): every field is the form's, the soundtrack too since task 4.15. The cover picker
    // starts from the cover shown, and a hidden one, which the client can't see, is kept by the server when the field
    // is left out (D-36).
    mutationFn: async (fields: EraFields) =>
      unwrap(
        await api.PUT('/api/v1/eras/{eraId}', {
          params: { path: { eraId: era.id } },
          body: body(fields),
        }),
      ),
    onSuccess: invalidate,
  });
}

/** What the Eras list is told when it opens after a delete (router state, task 4.23). */
export interface ErasLocationState {
  /** The deleted Era's name, for "Deleted Tasmania. Its weeks and entries are still in your journal." */
  deleted?: string;
}

/**
 * DELETE /eras/{id}. Task 4.23 (UX-02, REVIEW.md #7): it opens the Eras list from here, in the same moment the server
 * answers, and the deleted Era's own query is removed, never refetched. Refetching it first answered 404 while its
 * page was still on screen, which drew "This isn't here any more" with *Try again* and took the question away before
 * the page could leave. Its weeks and entries stay (D-22), so the feed and the weeks are read again.
 */
export function useDeleteEra() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async (era: Pick<Era, 'id' | 'title'>) =>
      unwrap(await api.DELETE('/api/v1/eras/{eraId}', { params: { path: { eraId: era.id } } })),
    onSuccess: async (_nothing, era) => {
      // Replace: Back never returns to the deleted Era's page. The navigation resolves once the list is drawn (its
      // screen loads lazily), and only then is the Era's query removed, so its page never draws it as missing.
      await navigate('/eras', {
        replace: true,
        state: { deleted: era.title } satisfies ErasLocationState,
      });
      queryClient.removeQueries({ queryKey: queryKeys.era(era.id), exact: true });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.eras(),
          predicate: (query) => query.queryKey[2] !== era.id,
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.feed() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.weeks() }),
      ]);
    },
  });
}

/** How many of an Era's weeks the cover picker reads at a time (one GET /weekly-logs/{id} each). */
export const COVER_WEEKS_STEP = 6;

/** A photo the cover picker offers: an image from an open entry inside the Era's dates. */
export interface CoverChoice {
  photo: Media;
  entryDate: string;
}

// TODO(human) PRACTICE: Write useEraPhotos(era, weekCount): the photos the cover picker offers (task 4.14, D-36). An
//   Era page knows only its weeks' ids (weeklyLogs, newest first), and each week's entries and photos come from
//   GET /weekly-logs/{id} (weekQuery, task 4.10). Read the first `weekCount` weeks in parallel with useQueries and use
//   its `combine` option to return ONE object: { photos, pending, failed, hasMore }. Offer only images (not voice
//   notes) from entries that aren't sealed and whose memory date is inside the Era's dates; newest week first.
// Hint: useQueries({ queries: ids.map((id) => weekQuery(id)), combine: (results) => ... }). Reusing weekQuery means
//   a week already opened is served from the cache under the same key. A sealed entry arrives with empty media
//   anyway (D-10), but check isLocked: a picker must never depend on that. An Era with no end has no upper date.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function useEraPhotos(era: EraDetail, weekCount: number) {
  const ids = era.weeklyLogs.slice(0, weekCount).map((week) => week.id);
  return useQueries({
    queries: ids.map((id) => weekQuery(id)),
    combine: (results) => ({
      photos: results.flatMap((result): CoverChoice[] =>
        (result.data?.entries ?? [])
          .filter(
            (entry) =>
              !entry.isLocked &&
              entry.entryDate >= era.startDate &&
              (era.endDate === null || entry.entryDate <= era.endDate),
          )
          .flatMap((entry) =>
            entry.media
              .filter((media) => media.mediaType.startsWith('image/'))
              .map((photo) => ({ photo, entryDate: entry.entryDate })),
          ),
      ),
      pending: results.some((result) => result.isPending),
      failed: results.some((result) => result.isError),
      hasMore: era.weeklyLogs.length > ids.length,
    }),
  });
}
// └── END ANSWER ▲ ──

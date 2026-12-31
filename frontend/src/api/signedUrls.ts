import { replaceEqualDeep } from '@tanstack/react-query';

// Task 4.24 review (SPRINT_PLAN 4.24 Done when: no long task over 200 ms after Save): every response signs its photos'
// URLs again (API_CONTRACT §Media), so a refetch of the feed after a save changed every photo entry's `fileUrl`,
// `thumbnailUrl` and `screenUrl`. TanStack Query's structural sharing then saw every such entry as new, the feed drew
// them all again, and the browser asked SeaweedFS for every photo again. `keepSignedUrls` is the feed's
// `structuralSharing`: a photo that came back unchanged keeps the URLs it already has while they are young, so its
// entry keeps its identity, and the memoised FeedEntry skips it.

/** The three presigned URLs on a media item (MediaResponse). Everything else must match for the old item to stay. */
const URL_FIELDS = new Set(['fileUrl', 'thumbnailUrl', 'screenUrl']);

/**
 * How long a signed URL may be kept across refetches. URLs last 60 minutes and cached data goes stale after 30
 * (queryClient.ts), so a URL kept for at most 15 minutes is at most 45 minutes old while its data counts as fresh:
 * a refetch on focus still brings new URLs before the old ones expire.
 */
export const KEEP_SIGNED_URLS_MS = 15 * 60 * 1000;

/**
 * When this tab first received each signed URL, by the URL itself (a new signing is a new URL). Not by object: TanStack
 * Query's replaceEqualDeep copies an object it can't keep, so a time stored on the item would be lost on the first
 * refetch that changed anything beside it, and that item's URLs would never be kept again (found by the review fix's
 * unit test). Times older than the keeping window are dropped on each call, so the map holds 15 minutes of URLs.
 */
const receivedAt = new Map<string, number>();

function forgetOld(now: number) {
  for (const [url, since] of receivedAt) {
    if (now - since >= KEEP_SIGNED_URLS_MS) receivedAt.delete(url);
  }
}

type Json = unknown;
type MediaLike = { id: string; fileUrl: string } & Record<string, unknown>;

function isPlainObject(value: Json): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A MediaResponse, wherever it sits in the response: an object with a string `id` and a string `fileUrl`. */
function isMedia(value: Json): value is MediaLike {
  return isPlainObject(value) && typeof value.id === 'string' && typeof value.fileUrl === 'string';
}

function collectMedia(value: Json, into: Map<string, MediaLike>) {
  if (Array.isArray(value)) {
    for (const item of value) collectMedia(item, into);
  } else if (isMedia(value)) {
    into.set(value.id, value);
  } else if (isPlainObject(value)) {
    for (const item of Object.values(value)) collectMedia(item, into);
  }
}

/** The same file with the same facts, whatever its URLs say. */
function sameMedia(a: MediaLike, b: MediaLike): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (!URL_FIELDS.has(key) && !Object.is(a[key], b[key])) return false;
  }
  return true;
}

/** A copy of `value` in which each media item that may keep its old URLs is the old object itself. */
function withKeptMedia(value: Json, old: Map<string, MediaLike>, now: number): Json {
  if (Array.isArray(value)) return value.map((item) => withKeptMedia(item, old, now));
  if (isMedia(value)) {
    const before = old.get(value.id);
    const since = before ? receivedAt.get(before.fileUrl) : undefined;
    if (
      before &&
      since !== undefined &&
      now - since < KEEP_SIGNED_URLS_MS &&
      sameMedia(before, value)
    ) {
      return before;
    }
    if (!receivedAt.has(value.fileUrl)) receivedAt.set(value.fileUrl, now);
    return value;
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, withKeptMedia(item, old, now)]),
    );
  }
  return value;
}

/**
 * TanStack Query's `structuralSharing` for a response that holds media items: it keeps an unchanged item's young URLs
 * (KEEP_SIGNED_URLS_MS), then shares everything equal with the old data as TanStack Query does by default
 * (replaceEqualDeep), so an entry nothing changed in is the same object as before.
 */
export function keepSignedUrls(
  oldData: unknown,
  newData: unknown,
  now: number = Date.now(),
): unknown {
  forgetOld(now);
  const old = new Map<string, MediaLike>();
  if (oldData !== undefined) collectMedia(oldData, old);
  return replaceEqualDeep(oldData, withKeptMedia(newData, old, now));
}

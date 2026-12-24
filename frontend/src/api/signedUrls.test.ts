import { expect, test } from 'vitest';
import { STALE_TIME_MS } from './queryClient';
import { KEEP_SIGNED_URLS_MS, keepSignedUrls } from './signedUrls';

// Task 4.24 review (SPRINT_PLAN 4.24 Done when: no long task over 200 ms after Save): a refetch of the feed keeps an
// unchanged photo's young URLs, so an entry nothing changed in keeps its identity and the memoised FeedEntry skips it.

const photo = (id: string, signing: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'PHOTO',
  width: 4000,
  height: 3000,
  fileUrl: `http://localhost:8333/${id}?sig=${signing}`,
  thumbnailUrl: `http://localhost:8333/${id}-t?sig=${signing}`,
  screenUrl: `http://localhost:8333/${id}-s?sig=${signing}`,
  ...extra,
});

const feed = (signing: string, title = 'A walk') => ({
  pages: [
    {
      items: [
        {
          id: 'week-1',
          entries: [
            { id: 'entry-1', title, media: [photo('m1', signing)] },
            { id: 'entry-2', title: 'Lunch', media: [photo('m2', signing)] },
          ],
        },
      ],
    },
  ],
  pageParams: [0],
});

test('a refetch that only signed the URLs again keeps the old data, every entry the same object', () => {
  const first = keepSignedUrls(undefined, feed('a'), 0);
  const second = keepSignedUrls(first, feed('b'), 60_000);
  expect(second).toBe(first);
});

test('an entry that changed is new, and only it: its unchanged neighbour keeps its identity and its URLs', () => {
  const first = keepSignedUrls(undefined, feed('a'), 0) as ReturnType<typeof feed>;
  const second = keepSignedUrls(first, feed('b', 'A long walk'), 60_000) as ReturnType<typeof feed>;
  const [changedBefore, sameBefore] = first.pages[0]!.items[0]!.entries;
  const [changed, same] = second.pages[0]!.items[0]!.entries;
  expect(changed).not.toBe(changedBefore);
  expect(changed!.title).toBe('A long walk');
  // Its photo didn't change, so it keeps the young URL too.
  expect(changed!.media[0]).toBe(changedBefore!.media[0]);
  expect(same).toBe(sameBefore);
});

test('a photo whose facts changed takes the new answer, URLs included', () => {
  const first = keepSignedUrls(undefined, feed('a'), 0) as ReturnType<typeof feed>;
  const next = feed('b');
  next.pages[0]!.items[0]!.entries[0]!.media[0] = photo('m1', 'b', { width: 1200 });
  const second = keepSignedUrls(first, next, 60_000) as ReturnType<typeof feed>;
  const media = second.pages[0]!.items[0]!.entries[0]!.media[0]!;
  expect(media.width).toBe(1200);
  expect(media.fileUrl).toContain('sig=b');
});

test('URLs are kept for at most 15 minutes, so a kept one is never near its 60-minute end while its data is fresh', () => {
  expect(KEEP_SIGNED_URLS_MS + STALE_TIME_MS).toBeLessThan(60 * 60 * 1000);
  const first = keepSignedUrls(undefined, feed('a'), 0) as ReturnType<typeof feed>;
  // Kept just before the limit, still counted from when the URL first arrived ...
  const kept = keepSignedUrls(first, feed('b'), KEEP_SIGNED_URLS_MS - 1) as ReturnType<typeof feed>;
  expect(kept).toBe(first);
  // ... and replaced at the limit, though the refetch in between kept it.
  const renewed = keepSignedUrls(kept, feed('c'), KEEP_SIGNED_URLS_MS) as ReturnType<typeof feed>;
  expect(renewed.pages[0]!.items[0]!.entries[0]!.media[0]!.fileUrl).toContain('sig=c');
  // A renewed URL starts its own 15 minutes.
  const again = keepSignedUrls(renewed, feed('d'), KEEP_SIGNED_URLS_MS + 60_000);
  expect(again).toBe(renewed);
});

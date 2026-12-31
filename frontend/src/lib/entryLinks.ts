// What a link into an entry's page carries besides its address (task 4.22), in React Router's location state: the
// photo that was tapped in the feed, and whether it was opened from *On this day*. State, not the query string,
// because neither is part of what the page is: a shared or reloaded address shows the entry plainly. The browser
// keeps it in history.state, so Back and Forward bring it back.

export interface EntryLinkState {
  /** The photo tapped in the feed's swipe, counted from 0 among the entry's photos: the page opens on it. */
  photo?: number;
  /** Opened from On this day: the page says how long ago it was and leads to the next memory (BM-05). */
  onThisDay?: boolean;
}

export const fromOnThisDay: EntryLinkState = { onThisDay: true };

/** Reads location.state, which is whatever any page put there (or null): only the fields that check out. */
export function readEntryLinkState(state: unknown): EntryLinkState {
  if (typeof state !== 'object' || state === null) return {};
  const { photo, onThisDay } = state as Record<string, unknown>;
  return {
    ...(Number.isInteger(photo) && (photo as number) >= 0 ? { photo: photo as number } : {}),
    ...(onThisDay === true ? { onThisDay: true } : {}),
  };
}

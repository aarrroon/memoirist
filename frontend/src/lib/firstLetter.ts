// Whether the first letter was skipped or written (task 4.16, D-33, F-01: "It isn't offered again"). Kept in this
// browser's local storage: Phase 1 has no account and no field for it on the server, and it is a convenience, not a
// record.
//
// Task 4.22 (FT-07, decision 14): the card no longer lives only on the empty feed. It stays, below the first entry,
// until the letter is written or skipped, so the first entry can't take it away without the user choosing. Writing it
// is marked too (capture marks it when the letter is sealed), because a sealed letter is just one more entry in a feed
// that is no longer empty. The feed reads the mark through useFirstLetterDone, so the card goes as soon as either
// happens, even while the feed stays on screen behind capture.

import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'memoirist.first-letter';

type Mark = 'skipped' | 'written';

/** This visit's mark, used only when storage is blocked (a private window), so Skip still hides the card. */
let kept: Mark | null = null;
const listeners = new Set<() => void>();

function readMark(): Mark | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'skipped' || value === 'written' ? value : null;
  } catch {
    return kept;
  }
}

function mark(value: Mark): void {
  kept = value;
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Nothing to keep it in; `kept` hides the card for this visit.
  }
  listeners.forEach((listener) => listener());
}

export function firstLetterSkipped(): boolean {
  return readMark() === 'skipped';
}

/** The letter was skipped or written: the card is never offered again. */
export function firstLetterDone(): boolean {
  return readMark() !== null;
}

export function skipFirstLetter(): void {
  mark('skipped');
}

/** Called when the first letter is sealed (CaptureForm, kind `letter`). */
export function markFirstLetterWritten(): void {
  mark('written');
}

/**
 * Whether the journal already holds a Loot Drop, sealed or opened (task 4.25, the user's answer of 2026-12-08): then
 * the first letter is never offered, so anyone who wrote one before task 4.22 started recording it doesn't see the
 * card again. It reads only what the feed already has: an entry's `unlockDate`, which a sealed card shows anyway (its
 * opening day), and how many rows the Opened row holds. It never looks inside a sealed entry, and counts nothing the
 * screen shows (D-10). Only the pages loaded so far are seen, which is enough: a letter sealed for a month is near the
 * top of the feed.
 */
export function holdsLootDrop(
  entries: Iterable<{ unlockDate: string | null }>,
  openedRows: number,
): boolean {
  if (openedRows > 0) return true;
  for (const entry of entries) {
    if (entry.unlockDate !== null) return true;
  }
  return false;
}

// TODO(human) PRACTICE: Write useFirstLetterDone(): a hook that re-renders its component when the letter is skipped or
//   written, here or in another tab, with React 19's useSyncExternalStore. The store is localStorage, and `listeners`
//   is how this module says it changed.
// Hint: useSyncExternalStore(subscribe, getSnapshot) wants a subscribe(onChange) that returns its unsubscribe, and a
//   snapshot that is a plain value (a boolean: a new object on each call would re-render forever). Another tab's
//   change arrives as a `storage` event on window (key null when storage was cleared); listen for it as well, and
//   remove both listeners when unsubscribed.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useFirstLetterDone(): boolean {
  return useSyncExternalStore(subscribe, firstLetterDone);
}
// └── END ANSWER ▲ ──

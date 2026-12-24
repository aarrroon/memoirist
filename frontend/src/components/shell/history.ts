import { useEffect, useRef } from 'react';
import { NavigationType, useLocation, useNavigationType, type Location } from 'react-router';

// Which page came before this one in the tab's history (task 4.27, BM-07, the UX run's decision 32). The back link
// ("← Journal") goes back in history when the page before is the place it names, so ScrollRestoration returns the
// reader to where they were in the feed (1,800 px down stayed 1,800, where a push to / started at 0). The browser
// doesn't say what is behind the current entry, so the shell writes it down as it goes: every history entry React
// Router makes has its own `key`, and the page before an entry never changes while that entry exists.
//
// Only what this tab has seen is known. After a reload, or on a deep link, nothing is known, and the back link links
// as before: navigate(-1) is used only when it is sure to land on the place the link names.

/** For each history entry seen in this tab (its location key), the pathname of the entry before it. */
const before = new Map<string, string>();
/** A long visit makes one entry per screen; the oldest are dropped past this, long after anyone goes back to them. */
const KEEP = 200;

/** The pathname of the history entry before the one with this key, when this tab saw it made. */
export function pageBefore(key: string): string | undefined {
  return before.get(key);
}

// TODO(human) PRACTICE: Write remember(previous, location, type), which useHistoryTrail() calls after each screen
// change to write down the page before the new history entry. `previous` is the location shown before this one
// (null on the first screen), `type` how React Router got here: PUSH added an entry after `previous`; REPLACE swapped
// `previous` for this one, so this one sits where `previous` sat; POP moved to an entry already made (Back, Forward).
// Hint: one Map.set for PUSH, one for REPLACE (what does the new entry inherit?), and nothing for POP: an entry's page
// before doesn't change when you return to it. Guard the first screen and a re-render with the same key.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
function remember(previous: Location | null, location: Location, type: NavigationType): void {
  if (!previous || previous.key === location.key) return;
  if (type === NavigationType.Push) {
    before.set(location.key, previous.pathname);
  } else if (type === NavigationType.Replace) {
    const earlier = before.get(previous.key);
    if (earlier !== undefined) before.set(location.key, earlier);
  }
  if (before.size > KEEP) before.delete(before.keys().next().value!);
}
// └── END ANSWER ▲ ──

/** Writes down the page before each new history entry. The shell calls it once, so it sees every navigation. */
export function useHistoryTrail(): void {
  const location = useLocation();
  const type = useNavigationType();
  const last = useRef<Location | null>(null);
  useEffect(() => {
    remember(last.current, location, type);
    last.current = location;
  }, [location, type]);
}

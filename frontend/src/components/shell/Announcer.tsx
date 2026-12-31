import { useUiStore } from '../../stores/ui';

// The shell's polite live region (task 4.20, the UX run's decision 12): it says "Saved" after a save that needs no
// toast, for someone who can't see the entry rise in. The region itself is always in the page, because a screen
// reader only speaks a change inside a live region it already knows; the words are a child keyed by the message, so
// the same "Saved" twice in a row is a new child and is said again. No `role="status"`: a screen's own status line
// keeps that role (decision 15), and one region per screen is what a screen reader's "read status" expects.
export function Announcer() {
  const announcement = useUiStore((s) => s.announcement);
  return (
    <div aria-live="polite" aria-atomic="true" data-testid="announcer" className="sr-only">
      {announcement && <span key={announcement.key}>{announcement.text}</span>}
    </div>
  );
}

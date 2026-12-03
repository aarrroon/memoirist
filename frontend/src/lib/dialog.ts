import { useCallback, useState } from 'react';

// Dialogs opened from state (task 4.19, DESIGN.md §7: a dialog "fades out" as it closes, D-44). Radix plays a closing
// animation only while the dialog stays mounted: it holds the content until `animationend`. A dialog drawn only while
// it is open (`{editing && <Dialog open />}`), or keyed by `open`, is taken away in the frame it closes, so it cuts.
// These two hooks keep such a dialog mounted and drive only its `open`, while each opening still starts afresh: fresh
// fields, and FormDialog remembering the button that opened it. EntryMenu's delete question works the same way.

/**
 * A number that goes up each time `open` turns true and stays the same while the dialog closes. As a `key`, it remakes
 * a form on every opening, never on a close; `> 0` means "opened at least once", for a dialog worth mounting only
 * from its first use (a lazily loaded panel, a mutation per row).
 */
export function useOpening(open: boolean): number {
  const [seen, setSeen] = useState({ open, opening: open ? 1 : 0 });
  // Storing what the last render saw, React's pattern for adjusting state when a prop changes: React draws again
  // at once with the new count, before anything reaches the screen.
  if (seen.open !== open) setSeen({ open, opening: open ? seen.opening + 1 : seen.opening });
  return seen.opening;
}

export interface DialogState<T> {
  /** What the dialog is about (a tag, a setting), kept after it closes so the fade shows the same words. */
  subject: T | null;
  open: boolean;
  /** Goes up on each opening: the dialog's `key`. */
  key: number;
  show: (subject: T) => void;
  hide: () => void;
}

/**
 * A dialog about one thing on the page, such as the tag a row's Rename opened. Render it while `subject` is set, with
 * `key={key}` and `open={open}`: it is made when it opens, stays while it fades out, and is made again for the next.
 */
export function useDialog<T>(): DialogState<T> {
  const [state, setState] = useState<{ subject: T | null; open: boolean; key: number }>({
    subject: null,
    open: false,
    key: 0,
  });
  const show = useCallback(
    (subject: T) => setState((now) => ({ subject, open: true, key: now.key + 1 })),
    [],
  );
  const hide = useCallback(() => setState((now) => ({ ...now, open: false })), []);
  return { ...state, show, hide };
}

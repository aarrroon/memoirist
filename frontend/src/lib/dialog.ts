import { useCallback, useEffect, useRef, useState } from 'react';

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

// Where focus goes after an action (task 4.23, the UX run's decision 15, REVIEW.md #5): back to the control that
// asked when it is still on the page and can take focus; else to the screen's status line (a screen that stays) or
// to #main (a screen that changed). Never left on <body>, where the next Tab starts again at the top.

/**
 * Whether focus can go back to this element: still in the page, and not inside something leaving (leave() makes a
 * leaving row inert, so its buttons can't take focus) or hidden.
 */
export function isFocusable(element: HTMLElement | null | undefined): element is HTMLElement {
  return !!element && element.isConnected && !element.closest('[inert]');
}

/** Focus the screen itself, `#main` (AppShell), without scrolling to it. */
export function focusMain(): void {
  document.getElementById('main')?.focus({ preventScroll: true });
}

/** Whether nothing holds focus now: it fell to <body> (its element was removed) or is nowhere. */
export function focusLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
}

/**
 * For a button that takes itself away when it works, such as *Try again* (task 4.23, UX-01): call the returned
 * function when it is pressed. If the button then leaves the page while holding focus, the screen (#main) takes it,
 * as decision 15 asks, instead of <body>.
 */
export function useFocusMainWhenGone(): () => void {
  const pressed = useRef(false);
  useEffect(
    () => () => {
      // Runs after React has taken the button out of the page, so a focus it held has already fallen to <body>.
      if (pressed.current && focusLost()) focusMain();
    },
    [],
  );
  return useCallback(() => {
    pressed.current = true;
  }, []);
}

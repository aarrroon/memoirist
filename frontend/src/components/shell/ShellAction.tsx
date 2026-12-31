import { type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SHELL_ACTION } from './places';

// An inner screen's one quiet action (Edit, Edit week), drawn at the right of the shell's bar: the phone's top bar,
// or the laptop's back-link row (task 4.27, UX-09, the UX run's decision 31, DESIGN.md §4 Shell). The bar belongs to
// the shell, but the action needs the screen's own state (the entry to edit, the week's dialog), so the screen renders
// it where it is, inside <ShellAction>, and a portal puts its DOM in the bar. Its handlers, state and context stay
// the screen's; Tab reaches it after the back link and before the screen, as it is drawn.
//
// The slot is found by its id, not handed down in a context: a context provider and its state in AppShell, which
// loads with the feed, cost the feed's first JavaScript the bytes it no longer had (design.md §6). This file is only
// in the lazy screens' chunks, so it can afford to heal itself: if the bar isn't drawn yet when the screen first
// draws its action (the shell remounted with the screen's data already cached), it looks again once both are in
// the document, rather than leaving the action missing until some later render (the close-out of task 4.27).

/** Draws its children in the shell's bar, at the right. */
export function ShellAction({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(() => document.getElementById(SHELL_ACTION));
  useEffect(() => {
    // After the commit the shell's bar is in the document too; a slot that was missing at first draw is found on
    // the next frame (a callback, so React's set-state-in-effect rule holds).
    if (slot?.isConnected) return;
    const frame = requestAnimationFrame(() => setSlot(document.getElementById(SHELL_ACTION)));
    return () => cancelAnimationFrame(frame);
  }, [slot]);
  return slot?.isConnected ? createPortal(children, slot) : null;
}

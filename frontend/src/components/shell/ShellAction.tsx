import { use, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ActionSlot } from './actionSlot';

// An inner screen's one quiet action (Edit, Edit week), drawn at the right of the shell's bar: the phone's top bar,
// or the laptop's back-link row (task 4.27, UX-09, the UX run's decision 31, DESIGN.md §4 Shell). The bar belongs to
// the shell, but the action needs the screen's own state (the entry to edit, the week's dialog), so the screen renders
// it where it is, inside <ShellAction>, and a portal puts its DOM in the bar. Its handlers, state and context stay
// the screen's; Tab reaches it after the back link and before the screen, as it is drawn.

/** Draws its children in the shell's bar, at the right. Nothing until the bar is drawn (the shell's first render). */
export function ShellAction({ children }: { children: ReactNode }) {
  const slot = use(ActionSlot);
  return slot ? createPortal(children, slot) : null;
}

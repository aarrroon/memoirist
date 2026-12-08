import { useUiStore } from '../stores/ui';

// One way to show a toast, from anywhere in the app (task 4.23, REVIEW.md #23, decision 19). This module is tiny and
// may load with the feed; Sonner and the toaster (components/Toaster.tsx) are fetched on the first notice, so they
// stay out of the feed's first JavaScript (design.md §6). The shell mounts the toaster when the UI store says it has
// been asked for; a toast sent while it is still loading is shown once it subscribes.

/** A button in the toast: *Go there*, *Undo*. */
export interface NoticeAction {
  label: string;
  onClick: () => void;
}

export interface NoticeOptions {
  /** A toast with an action stays 10 s, pauses while hovered or focused, and has a close button (decision 19). */
  action?: NoticeAction;
}

/** How long a toast with an action stays: long enough to reach it by keyboard (WCAG 2.2.1, decision 19). */
export const ACTION_TOAST_MS = 10_000;

/** Shows a toast. Fire and forget: it never throws and never waits, so an action never waits for it. */
export function notify(message: string, options: NoticeOptions = {}): void {
  useUiStore.getState().showToaster();
  void import('./toasts').then(({ show }) => show(message, options));
}

import { useUiStore } from '../../stores/ui';

// Where focus goes when capture closes (task 4.20; REVIEW #5: UX-01, FT-02, DW-10, BM-02). Capture opens from state,
// not from a Radix Trigger, so Radix only knows the element that had focus when the sheet opened: the Write menu's
// item, gone with its menu. Its own return therefore dropped focus on <body>, where a keyboard or screen-reader user
// is lost. CaptureView calls this as the frame starts to leave (focus is still inside it), and again from Radix's
// onCloseAutoFocus once it has gone, in case anything dropped focus meanwhile.
//
// The order of the answers:
// 1. Focus that isn't lost stays: a saved entry may already have it (FeedEntry brings it into view the moment capture
//    has gone). Lost means on <body>, on an element taken out of the page, or inside the frame that is leaving.
// 2. Otherwise the control that opened capture (Write, *Write your first entry*, *Write the letter*, *Reply to past
//    you*), if it is still in the page. After a save, it holds focus until the saved entry is drawn and takes it.
// 3. Otherwise `#main`, the app's fallback when the screen changed under the user (the UX run's decision 15).

/**
 * Moves focus to where it belongs as capture closes, unless it is somewhere that still makes sense. `leaving`: the
 * parts on their way out (the sheet, the discard question), where focus can't stay.
 */
export function returnFocus(...leaving: (Element | null)[]): void {
  // TODO(human) PRACTICE: Write the last step of the WAI-ARIA dialog pattern: when a dialog closes, focus goes back to
  // the control that opened it. Capture remembers that control in the UI store (`opener`, set by openCapture). This
  // runs as the sheet starts to slide away (`leaving` holds the sheet and the discard question, and focus is still in
  // one of them), and again after it has gone, when a saved entry may already have taken focus. The opener may have
  // left the page (*Write your first entry* is replaced by the feed once the first entry is saved).
  // Hint: decide first whether focus is lost: `document.activeElement` is `document.body`, isn't `isConnected`, or
  // is inside one of `leaving` (`contains`). Then the opener if it is still in the page, else decision 15's `#main`.
  // Focus without scrolling, or the page jumps back to wherever the opener is.
  // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
  const active = document.activeElement;
  const lost =
    !active ||
    active === document.body ||
    !active.isConnected ||
    leaving.some((part) => part?.contains(active));
  if (!lost) return;
  const { opener } = useUiStore.getState();
  const target = opener?.isConnected ? opener : document.getElementById('main');
  target?.focus({ preventScroll: true });
  // └── END ANSWER ▲ ──
}

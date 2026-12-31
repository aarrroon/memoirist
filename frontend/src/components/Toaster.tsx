import { X } from 'lucide-react';
import type { FocusEvent } from 'react';
import { Toaster as SonnerToaster } from 'sonner';
import { holdToasts } from '../lib/toasts';

// The app's one toaster (task 4.23; it was capture's CaptureToaster from task 4.6). Sonner (D-13) with `unstyled`, so
// each part takes token classes instead: `--page`, the one shadow and `lg` corners, like the other floating things,
// in Instrument Sans (task 4.19). It sits above the tab bar on a phone, and its motion is retimed to the tokens in
// index.css (DESIGN.md §7). The shell mounts it on the first notice (lib/notify.ts), never with the feed.
//
// A toast with an action (decision 19, REVIEW.md #23): Sonner's 4 s was too short to reach *Go there* by keyboard
// (WCAG 2.2.1). It stays 10 s, has a close button, and pauses while it is hovered (Sonner's own) or focused (here).
export default function Toaster() {
  const outside = (event: FocusEvent<HTMLDivElement>) =>
    !(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget));
  return (
    <div
      onFocus={(event) => {
        if (outside(event)) holdToasts(true);
      }}
      onBlur={(event) => {
        if (outside(event)) holdToasts(false);
      }}
    >
      <SonnerToaster
        position="bottom-center"
        offset={{ bottom: 80 }}
        mobileOffset={{ bottom: 80 }}
        icons={{ close: <X size={20} aria-hidden /> }}
        toastOptions={{
          unstyled: true,
          closeButtonAriaLabel: 'Close',
          classNames: {
            toast:
              'flex w-full items-center gap-4 rounded-lg border border-line bg-page px-4 py-3 font-text text-body text-ink shadow-float',
            content: 'min-w-0 flex-1',
            actionButton:
              'min-h-11 shrink-0 rounded-full border border-control px-4 font-text text-body font-strong text-ink transition-colors duration-(--duration-quick) hover:bg-surface',
            // Sonner draws the close button first; `order-last` puts it at the end of the row, after the action.
            closeButton:
              'order-last -mr-3 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors duration-(--duration-quick) hover:bg-surface hover:text-ink',
          },
        }}
      />
    </div>
  );
}

import { toast } from 'sonner';
import { ACTION_TOAST_MS, type NoticeOptions } from './notify';

// What lib/notify.ts loads on the first notice (task 4.23): Sonner's toast() and the bookkeeping the app's toaster
// (components/Toaster.tsx) needs. Never imported by anything the feed loads at start, so Sonner stays out of the
// feed's first JavaScript (design.md §6). A toast sent before the toaster has mounted isn't lost: Sonner 2.0.8
// replays every active toast to a toaster when it subscribes (its Observer.subscribe).

/** The action toasts on screen now, by id, so focus can hold and release them. */
const live = new Map<string, { message: string; notice: NoticeOptions }>();

function toastOptions({ action }: NoticeOptions, id: string, duration: number) {
  const forget = () => live.delete(id);
  return {
    id,
    duration,
    closeButton: true,
    action: action && {
      label: action.label,
      onClick: () => {
        forget();
        action.onClick();
      },
    },
    onDismiss: forget,
    onAutoClose: forget,
  };
}

/** Called by notify() once this module has loaded. */
export function show(message: string, notice: NoticeOptions): void {
  if (!notice.action) {
    toast(message);
    return;
  }
  const id = crypto.randomUUID();
  live.set(id, { message, notice });
  toast(message, toastOptions(notice, id, ACTION_TOAST_MS));
}

/**
 * Focus entered (true) or left (false) the toasts. Sonner 2.0.8 pauses its timer for a pointer only (`expanded`,
 * `interacting`), so focus is handled here: updating a toast with an endless duration clears Sonner's timer, and
 * giving it back its 10 s starts a fresh one, so a keyboard user who tabs away has the whole time to come back.
 */
export function holdToasts(paused: boolean): void {
  // Only the toasts still on screen: one Sonner has already dismissed is never brought back.
  const shown = new Set(toast.getToasts().map((active) => active.id));
  for (const [id, { message, notice }] of live) {
    if (!shown.has(id)) {
      live.delete(id);
      continue;
    }
    toast(message, toastOptions(notice, id, paused ? Infinity : ACTION_TOAST_MS));
  }
}

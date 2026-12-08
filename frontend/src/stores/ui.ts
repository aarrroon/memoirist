import { create } from 'zustand';

// UI state only (D-13, frontend.md): which panel is open, never anything the server owns. Server data lives in
// TanStack Query's cache; copying it here would give two answers to "what is this entry's title?".

/**
 * What capture opens as (DESIGN.md §4 Shell): a new entry, a photo dump (D-34) or a diary page (D-20) from the Write
 * menu, or the first letter from the first-run screen (task 4.16, D-33), which is sealed for a month when saved.
 */
export type CaptureKind = 'entry' | 'dump' | 'page' | 'letter';

export interface OpenOptions {
  /** The opened Loot Drop a reply answers (task 4.16). */
  replyTo?: string;
  /** The saved entry Edit opens capture on (task 4.21, F-09): capture reads it fresh and saves with a full PUT. */
  edit?: string;
  /** The control that opened capture, which gets focus back when it closes without a save (task 4.20, UX-01). */
  opener?: HTMLElement | null;
}

export interface CloseOptions {
  /** The entry just saved: brought into view and focused once capture has left the screen (task 4.20, #8). */
  land?: string;
  /**
   * The save sealed it (task 4.20 review, D-10): focus goes only to its sealed card, never to a copy the feed still
   * holds whole from before the seal.
   */
  sealed?: boolean;
  /**
   * Focus the entry only where it already is on screen, with no jump: a photo dump's first filed entry, usually a
   * backdated day far down the feed (DESIGN.md §7, "Photo dump filed"; task 4.20 review).
   */
  inPlace?: boolean;
  /** A polite message for screen readers, said by the shell's live region ("Saved", decision 12). */
  say?: string;
}

/** The entry capture just saved, waiting to be drawn so it can be brought into view and focused (task 4.20). */
export interface Landing {
  id: string;
  /** Land only once the feed draws it sealed (D-10). */
  sealed: boolean;
  /** Focus it only if it is already on screen; never jump to it. */
  inPlace: boolean;
}

interface UiState {
  /** The capture view that is open, or null. features/capture/CaptureHost draws the sheet (phone) or dialog (laptop)
   *  that reads it (task 4.6). 'dump' opens the photo dump (task 4.13, features/capture/PhotoDump.tsx). */
  capture: CaptureKind | null;
  /**
   * The opened Loot Drop that *Reply to past you* answers (task 4.16, D-33), or null. Only its id: which entry the
   * open sheet is about is UI state, while the Loot Drop itself stays in the query cache.
   */
  replyTo: string | null;
  /**
   * The saved entry capture is editing (task 4.21, F-09), or null for a new one. Only its id, like `replyTo`: the
   * entry itself is read into the query cache, and its values into the form's own state, never into this store.
   */
  editing: string | null;
  /** The button that opened capture (Write, *Write your first entry*, *Write the letter*, *Reply to past you*). */
  opener: HTMLElement | null;
  /**
   * True from the moment capture opens until its sheet or dialog has finished leaving (task 4.20). An entry that
   * arrives meanwhile waits, unseen, and rises in only once nothing covers it (DESIGN.md §7, "Save from capture").
   */
  captureShown: boolean;
  /** The entry to bring into view and focus once it is drawn and capture has gone; then null again. */
  landing: Landing | null;
  /** The shell's live region (task 4.20): `key` changes on every message, so the same words are said again. */
  announcement: { text: string; key: number } | null;
  openCapture: (kind: CaptureKind, options?: OpenOptions) => void;
  closeCapture: (options?: CloseOptions) => void;
  /** Capture's sheet or dialog has left the screen. */
  captureGone: () => void;
  clearLanding: () => void;
  /**
   * The landing's entry never showed up (saved from another screen, or not drawn in time): the landing goes, and so
   * does that entry's arriving mark, so it doesn't rise in later as if just saved when it is loaded from the server
   * (DESIGN.md §7; task 4.20 review).
   */
  letGoLanding: () => void;
  announce: (text: string) => void;
  /**
   * Entries that rise in the next time they are drawn (task 4.19, DESIGN.md §7): just saved, restored or filed.
   * Only ids, and a one-shot mark: src/lib/motion.ts sets it (markArriving) and clears it once the entry is drawn
   * (useArriving), so an entry loaded from the server never rises.
   */
  arriving: readonly string[];
  markArriving: (ids: readonly string[]) => void;
  clearArriving: (id: string) => void;
  /**
   * Whether the feed's *On this day* list is open (task 4.22, BM-05). Kept here, not in the row, so it is still open
   * after the reader opens a memory and comes Back, for the rest of the visit. A reload starts it closed.
   */
  onThisDayOpen: boolean;
  setOnThisDayOpen: (open: boolean) => void;
  /**
   * Whether the app's one toaster has been asked for (task 4.23, lib/notify.ts). The shell mounts it, and its Sonner
   * chunk loads, on the first notice, then keeps it, so a toast outlives the screen or sheet that sent it.
   */
  toaster: boolean;
  showToaster: () => void;
}

// `create<UiState>()(...)`, with the extra (), is Zustand's curried form for TypeScript: it lets the type be
// given while the rest is inferred. Components read a slice with a selector, useUiStore((s) => s.capture), so
// they re-render only when that slice changes.
export const useUiStore = create<UiState>()((set) => ({
  capture: null,
  replyTo: null,
  editing: null,
  opener: null,
  captureShown: false,
  landing: null,
  announcement: null,
  openCapture: (kind, options) =>
    set({
      capture: kind,
      replyTo: options?.replyTo ?? null,
      editing: options?.edit ?? null,
      opener: options?.opener ?? null,
      captureShown: true,
      // A new capture outranks a landing still waiting for its entry.
      landing: null,
    }),
  closeCapture: (options) =>
    set((s) => ({
      capture: null,
      replyTo: null,
      editing: null,
      landing: options?.land
        ? {
            id: options.land,
            sealed: options.sealed ?? false,
            inPlace: options.inPlace ?? false,
          }
        : null,
      announcement: options?.say
        ? { text: options.say, key: (s.announcement?.key ?? 0) + 1 }
        : s.announcement,
    })),
  // Only once capture is really closed: React's StrictMode runs a mount's cleanup once in development, and a sheet
  // that has only just opened hasn't gone anywhere.
  captureGone: () => set((s) => (s.capture === null ? { captureShown: false } : {})),
  clearLanding: () => set({ landing: null }),
  letGoLanding: () =>
    set((s) =>
      s.landing ? { landing: null, arriving: s.arriving.filter((id) => id !== s.landing?.id) } : {},
    ),
  announce: (text) => set((s) => ({ announcement: { text, key: (s.announcement?.key ?? 0) + 1 } })),
  arriving: [],
  markArriving: (ids) => set((s) => ({ arriving: [...new Set([...s.arriving, ...ids])] })),
  clearArriving: (id) => set((s) => ({ arriving: s.arriving.filter((marked) => marked !== id) })),
  onThisDayOpen: false,
  setOnThisDayOpen: (open) => set({ onThisDayOpen: open }),
  toaster: false,
  showToaster: () => set((s) => (s.toaster ? {} : { toaster: true })),
}));

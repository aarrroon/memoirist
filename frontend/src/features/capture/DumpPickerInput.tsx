import type { RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ACCEPT_PHOTOS, giveDumpPicks } from './dumpPicks';

// The photo picker that a Photo dump button opens in its own tap (task 4.24, DW-08): the Write menu's and the first
// run's. A browser opens a picker only during a tap, and the dump's sheet loads later, so the button holds this input
// and the dump takes what was picked through dumpPicks.ts. It sits in the body, not beside the button, so it never
// counts as a column of the tab bar. Small on purpose: it loads with the shell.
// Hidden from screen readers (task 4.24 review): only a button's script opens it, never Tab, and the tab bar, the side
// nav and the first-run screen each hold one, so a reader's browse mode would otherwise meet two or three unlabelled
// copies outside any landmark, one of them from the nav that CSS hides at this width.

export function DumpPickerInput({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  return createPortal(
    <input
      ref={inputRef}
      type="file"
      multiple
      accept={ACCEPT_PHOTOS}
      aria-label="Photos for a photo dump"
      tabIndex={-1}
      aria-hidden="true"
      className="sr-only"
      onChange={(event) => {
        const files = Array.from(event.target.files ?? []);
        // Cleared, so picking the same photos for the next dump still fires a change.
        event.target.value = '';
        if (files.length > 0) giveDumpPicks(files);
      }}
    />,
    document.body,
  );
}

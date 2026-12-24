import { BookOpen, Images, Plus, Type } from 'lucide-react';
import { useRef } from 'react';
import { DumpPickerInput } from '../../features/capture/DumpPickerInput';
import { openDumpPicker } from '../../features/capture/dumpPicks';
import { preloadCapture } from '../../features/capture/preload';
import { useUiStore, type CaptureKind } from '../../stores/ui';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

// The one Write button (CLAUDE.md, Design rules; DESIGN.md §4 Shell): a plus, never a pencil. It is a menu button
// (DESIGN.md §8) that offers New entry, Photo dump and Diary page, and choosing one opens that capture view through
// the UI store. features/capture/CaptureHost draws the capture sheet or dialog (task 4.6).
//
// Task 4.20: opening the menu starts fetching capture's code (MO-03), so it is usually in by the time a choice is
// made and the sheet opens at once, with the caret in the text. The button is handed to capture as its opener, which
// gets focus back when capture closes without a save (UX-01).
//
// Task 4.24 (DW-08): Photo dump opens the photo picker in the same tap as its sheet, from this menu's own file input,
// because a browser opens a picker only during a tap and the sheet loads later. Cancelling the picker leaves the sheet
// with Choose photos.

const CHOICES: { kind: CaptureKind; label: string; Icon: typeof Plus }[] = [
  { kind: 'entry', label: 'New entry', Icon: Type },
  { kind: 'dump', label: 'Photo dump', Icon: Images },
  { kind: 'page', label: 'Diary page', Icon: BookOpen },
];

/**
 * `tab`: the centre column of the phone's tab bar, a 48 × 28 accent pill over the label "Write", with the menu
 * above it. `side`: the laptop's full-width accent pill, with the menu below it.
 */
export function WriteMenu({ variant }: { variant: 'tab' | 'side' }) {
  const openCapture = useUiStore((s) => s.openCapture);
  const trigger = useRef<HTMLButtonElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const choose = (kind: CaptureKind) => {
    openCapture(kind, { opener: trigger.current });
    if (kind === 'dump') openDumpPicker(photoInput.current);
  };

  return (
    <>
      <DropdownMenu
        onOpenChange={(open) => {
          if (open) preloadCapture();
        }}
      >
        <DropdownMenuTrigger asChild>
          {variant === 'tab' ? (
            <button
              ref={trigger}
              type="button"
              className="flex flex-col items-center justify-center gap-1 text-meta text-ink focus-visible:-outline-offset-2"
            >
              <span className="flex h-7 w-12 items-center justify-center rounded-full bg-accent text-on-accent">
                <Plus size={20} aria-hidden />
              </span>
              Write
            </button>
          ) : (
            <button
              ref={trigger}
              type="button"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-4 text-body font-strong text-on-accent"
            >
              <Plus size={20} aria-hidden />
              Write
            </button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          // A choice opens capture, which takes focus (task 4.6). Radix would otherwise put focus back on Write as the
          // menu closes, behind the sheet. Escape without a choice still returns focus to Write.
          onCloseAutoFocus={(event) => {
            if (useUiStore.getState().capture !== null) event.preventDefault();
          }}
          side={variant === 'tab' ? 'top' : 'bottom'}
          align={variant === 'tab' ? 'center' : 'start'}
        >
          {CHOICES.map(({ kind, label, Icon }) => (
            <DropdownMenuItem key={kind} onSelect={() => choose(kind)}>
              <Icon size={20} aria-hidden className="text-ink-2" />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DumpPickerInput inputRef={photoInput} />
    </>
  );
}

import { Ellipsis, Maximize2, SquarePen, Trash2 } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { Link } from 'react-router';
import { StarMark } from '../../components/TravellingStar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { useUiStore } from '../../stores/ui';
import { preloadCapture } from '../capture/preload';

// The delete question and its alert dialog load on the first ⋯ (task 4.23), not with the feed: the feed's first
// JavaScript had a few hundred bytes left of its 200 kB (design.md §6).
const loadDeleteDialog = () => import('../deleted/DeleteEntryDialog');
const DeleteEntryDialog = lazy(() =>
  loadDeleteDialog().then((module) => ({ default: module.DeleteEntryDialog })),
);

/**
 * An entry's *more actions* menu in the feed (F-09 "Starts from: an entry's more actions menu", task 4.12): Open the
 * entry; Edit, which opens capture filled with it (task 4.21, F-09); Seal as Loot Drop (task 4.21, F-06); and Delete,
 * last, which asks first and moves it to Recently deleted (D-30). A quiet 44 px icon button beside the entry's text,
 * so it adds no row to the first screen (D-25). Only an entry that can be read has one: a sealed card shows its dates
 * and countdown and nothing else (D-10), and its own page keeps *Extend the seal* and *Delete* (F-07).
 */
export function EntryMenu({
  entryId,
  name,
  onSeal,
}: {
  entryId: string;
  name: string;
  /** Seal as Loot Drop: the feed entry opens the seal panel, which outlives this menu once the entry is sealed. */
  onSeal: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  // The dialog (and its delete mutation) is mounted the first time Delete is chosen, not once per card in the feed,
  // and then stays, so closing it never unmounts it mid-close.
  const [asked, setAsked] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const openCapture = useUiStore((s) => s.openCapture);

  return (
    <>
      <DropdownMenu
        onOpenChange={(open) => {
          // Edit opens capture: its code is fetched as the menu opens, like the Write menu's (task 4.20, MO-03).
          // So is Delete's question, so it opens at once when chosen.
          if (open) {
            preloadCapture();
            void loadDeleteDialog();
          }
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            ref={trigger}
            type="button"
            aria-label={`More actions for ${name}`}
            className="-my-3 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors duration-(--duration-quick) hover:bg-surface hover:text-ink"
          >
            <Ellipsis size={20} aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          // Edit opens capture, which takes focus; Radix would otherwise put it back on ⋯, behind the sheet. The
          // button is still capture's opener, so Cancel returns focus to it (task 4.20).
          onCloseAutoFocus={(event) => {
            if (useUiStore.getState().capture !== null) event.preventDefault();
          }}
        >
          <DropdownMenuItem asChild>
            <Link to={`/entries/${entryId}`}>
              <Maximize2 size={20} aria-hidden />
              Open
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => openCapture('entry', { edit: entryId, opener: trigger.current })}
          >
            <SquarePen size={20} aria-hidden />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onSeal}>
            <StarMark size={20} />
            Seal as Loot Drop
          </DropdownMenuItem>
          {/* The dialog opens once the menu has closed, so the menu's own focus return can't pull focus back. */}
          {/* Task 4.23 (decision 61): a destructive item's words and icon are --danger, so it reads as one before it is
              chosen. */}
          <DropdownMenuItem
            className="text-danger"
            onSelect={() => {
              setAsked(true);
              setDeleting(true);
            }}
          >
            <Trash2 size={20} aria-hidden />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {asked && (
        <Suspense fallback={null}>
          <DeleteEntryDialog
            entryId={entryId}
            sealed={false}
            open={deleting}
            onOpenChange={setDeleting}
            returnFocus={trigger}
            // Task 4.23: once deleted, the entry fades and its gap closes (leave(), DESIGN.md §7).
            leaving={() => trigger.current?.closest('article') ?? null}
          />
        </Suspense>
      )}
    </>
  );
}

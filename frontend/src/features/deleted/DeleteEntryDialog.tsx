import { useEffect, useRef, type RefObject } from 'react';
import { useDeleteEntry } from '../../api/deleteEntry';
import { problemMessage } from '../../api/problem';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { focusMain, isFocusable } from '../../lib/dialog';

// The delete question (task 4.12, F-09 step 1, D-30): one alert dialog for every Delete, from a feed entry's menu,
// an entry's page and a Loot Drop's page (task 4.8 wrote its copy). It says where the entry goes and for how long,
// so deleting never feels final: that is what Recently deleted is for. Task 4.23: its Delete is filled --danger
// (decision 61), and once the server has it a toast offers Undo (decision 20, useDeleteEntry).

export function DeleteEntryDialog({
  entryId,
  sealed,
  open,
  onOpenChange,
  returnFocus,
  onDeleted,
  leaving,
}: {
  entryId: string;
  /** A sealed Loot Drop stays sealed in Recently deleted (D-10), and the question says so. */
  sealed: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that asked, which gets focus back when the dialog closes, if it is still on the page. */
  returnFocus: RefObject<HTMLElement | null>;
  /** After the server has the delete: the page leaves for the Journal. */
  onDeleted?: () => void;
  /** The feed's card, which fades and closes its gap once the server has the delete (task 4.23, leave()). */
  leaving?: () => HTMLElement | null;
}) {
  const remove = useDeleteEntry(entryId, { leaving });
  // The card, and this dialog with it, can leave the page while the dialog is still open (a refetch from another
  // tab's change), so onCloseAutoFocus never runs. Then focus goes to the screen on unmount.
  const openNow = useRef(open);
  useEffect(() => {
    openNow.current = open;
  }, [open]);
  useEffect(
    () => () => {
      if (!openNow.current) return;
      // Radix's focus scope, unmounting with us, puts focus back on the (gone) trigger in a setTimeout of its own,
      // which lands on <body>; two timer turns later the screen takes it, unless something else already has.
      setTimeout(() =>
        setTimeout(() => {
          if (document.activeElement === document.body) focusMain();
        }),
      );
    },
    [],
  );

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) remove.reset();
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // The asking button may be going with its entry (the feed's card is leaving, inert, decision 15) or gone
          // with its page: then focus goes to the screen itself, never to the top of the document.
          if (isFocusable(returnFocus.current)) returnFocus.current.focus();
          else focusMain();
        }}
      >
        <AlertDialogTitle className="font-display text-title">
          {sealed ? 'Delete this Loot Drop?' : 'Delete this entry?'}
        </AlertDialogTitle>
        <AlertDialogDescription className="text-body text-ink-2">
          {sealed
            ? 'It moves to Recently deleted, still sealed. You can restore it there for 30 days.'
            : 'It moves to Recently deleted. You can restore it there for 30 days.'}
        </AlertDialogDescription>
        {remove.isError && (
          <p role="alert" className="text-small text-danger">
            {problemMessage(remove.error)}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="secondary">Keep it</Button>
          </AlertDialogCancel>
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(undefined, {
                onSuccess: () => {
                  onOpenChange(false);
                  onDeleted?.();
                },
              })
            }
          >
            Delete
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { Drawer } from 'vaul';
import { useEntryToEdit, type Entry } from '../../api/entries';
import { ApiProblem, problemMessage } from '../../api/problem';
import { queryKeys } from '../../api/queryKeys';
import { useMe } from '../../api/users';
import { Button } from '../../components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  Dialog,
  DialogContent,
  DialogTitle,
} from '../../components/ui/dialog';
import { useUiStore, type CaptureKind, type CloseOptions } from '../../stores/ui';
import { playSealing, sealedCard } from '../lootdrop/sealing';
import { CaptureForm } from './CaptureForm';
import { clearDraft } from './draft';
import { PhotoDump } from './PhotoDump';
import { returnFocus } from './returnFocus';

// The frame around capture (DESIGN.md §4 Write, task 4.6): a full-screen Vaul sheet on a phone or tablet, and a dialog
// up to 960 px wide on a laptop (from `lg`, 64rem). Both trap focus and close with Escape (DESIGN.md §8). Closing
// with unsaved changes asks Keep editing or Discard (D-23, G-01). This module and everything it imports (TipTap,
// dnd-kit, Vaul, the date picker) is loaded only when capture first opens (design.md §6), by CaptureHost.
//
// Task 4.20: CaptureHost keeps this frame in the page after capture closes and drives only `open`, so the sheet
// slides down and the dialog fades out before they go (MO-02, DESIGN.md §7). Radix holds the content until its exit
// animation ends; the content's unmount is therefore the moment capture has left the screen (`Gone`), which lets a
// saved entry rise in only once nothing covers it.

const LAPTOP = '(min-width: 64rem)';

/**
 * Drawn inside the content: Radix unmounts it when the exit animation has ended, so capture has gone. After a seal
 * (the first letter's too) that is when the sealing moment plays, on the sealed card the feed has already drawn and
 * kept unseen until now (task 4.28, DESIGN.md §7). It starts in the same turn, so no frame shows the card before it.
 */
function Gone() {
  useEffect(
    () => () => {
      const { landing, captureGone } = useUiStore.getState();
      captureGone();
      if (landing?.sealed) playSealing(sealedCard(landing.id));
    },
    [],
  );
  return null;
}

export default function CaptureView({
  kind,
  replyTo = null,
  editing = null,
  open = true,
  entered = false,
}: {
  kind: CaptureKind;
  /** The opened Loot Drop a reply answers (task 4.16, D-33). */
  replyTo?: string | null;
  /** The saved entry Edit opened capture on (task 4.21, F-09), or null for a new one. */
  editing?: string | null;
  /** False once capture is closing: the frame plays its exit, then Radix takes the content away (task 4.20). */
  open?: boolean;
  /** The empty frame already arrived while this module loaded (MO-03), so the sheet or dialog doesn't arrive again. */
  entered?: boolean;
}) {
  const close = useUiStore((s) => s.closeCapture);
  // Task 4.20 review: a seal now keeps capture open until every list shows its sealed card, which can take seconds on
  // a slow phone, and Cancel still works meanwhile. A save that ends after this capture has closed (discarded while
  // it ran, or replaced by a newer opening, which unmounts this one) mustn't close the capture open now, or bring its
  // entry into view out of the blue.
  const mounted = useRef(true);
  const stillOpen = useRef(open);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    stillOpen.current = open;
  }, [open]);
  const done = (options?: CloseOptions) => {
    if (mounted.current && stillOpen.current) close(options);
  };
  const me = useMe();
  // Edit (task 4.21): the form starts from the entry as the server has it now, so it waits for that read.
  const toEdit = useEntryToEdit(editing);
  // The first answer is kept: the form is built from it once, and a later read of the same entry (a refetch, the
  // save's own answer) must never take the form away and rebuild it mid-edit.
  const [edited, setEdited] = useState<{ entry: Entry | null } | null>(null);
  if (editing && toEdit.ready && edited === null) {
    setEdited({ entry: toEdit.isError ? null : (toEdit.data ?? null) });
  }
  // F-09: an entry deleted on another device says so, and the lists that still show it are read again.
  const gone = toEdit.error instanceof ApiProblem && toEdit.error.kind === 'not-found';
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!gone) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.feed() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.timelines() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.weeks() });
  }, [gone, queryClient]);
  // Chosen once, when capture opens. Following the width live would swap the sheet for the dialog when a tablet turns
  // (1024 px is `lg`), which remounts the form and drops the photos picked so far: they can't be kept in the draft.
  const [isLaptop] = useState(() => window.matchMedia(LAPTOP).matches);
  const [asking, setAsking] = useState(false);
  const titleId = useId();
  // Keep editing puts the caret back in the text (task 4.20, FT-02): the form says how. The photo dump has no text,
  // so Radix's own return (to the control that asked) stands.
  const focusWriting = useRef<(() => void) | null>(null);
  const discarding = useRef(false);
  // Task 4.24's keyboard walk: Escape on the dump asks from whatever had focus (a photo's options button), and
  // Radix's own return then left focus on <body>. Keep editing goes back to that control instead.
  const askedFrom = useRef<HTMLElement | null>(null);

  // The photo dump keeps no draft (task 4.13: picked files can't go into local storage), so closing it must leave a
  // New entry draft alone.
  const dump = kind === 'dump';
  // Edit keeps no draft either (task 4.21): the one draft belongs to a new entry, and discarding an edit must not
  // take away the New entry draft waiting for the user.
  const discardDraft = () => {
    if (!dump && !editing) clearDraft();
  };

  const requestClose = (dirty: boolean) => {
    if (dirty) {
      discarding.current = false;
      askedFrom.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setAsking(true);
    } else {
      // Nothing worth keeping: an empty draft shouldn't come back next time.
      discardDraft();
      close();
    }
  };

  // Escape and the scrim reach the frame, not the form, so the form keeps the frame told whether it is dirty. A ref,
  // because the answer is only read when closing and needn't re-render anything.
  const dirty = useRef(false);

  const frameProps = {
    zone: me.data?.timezone ?? '',
    titleId,
    layout: isLaptop ? ('dialog' as const) : ('sheet' as const),
    onRequestClose: requestClose,
    onDone: done,
    onDirtyChange: (value: boolean) => {
      dirty.current = value;
    },
  };

  const form = !me.data ? null : editing && !edited ? null : editing && !edited?.entry ? (
    <EditUnavailable
      titleId={titleId}
      message={gone ? 'This memory was deleted.' : problemMessage(toEdit.error)}
      onClose={() => close()}
    />
  ) : dump ? (
    <PhotoDump {...frameProps} />
  ) : (
    <CaptureForm
      kind={kind}
      zone={me.data.timezone}
      birthday={me.data.birthday}
      replyTo={replyTo}
      editing={edited?.entry ?? null}
      titleId={titleId}
      layout={isLaptop ? 'dialog' : 'sheet'}
      onRequestClose={requestClose}
      onDone={done}
      onDirtyChange={(value) => {
        dirty.current = value;
      }}
      focusRef={focusWriting}
      open={open}
    />
  );
  const body = (
    <>
      <Gone />
      {form ?? (
        <p className="px-4 py-4 text-body text-ink-2" id={titleId}>
          Opening…
        </p>
      )}
    </>
  );

  const onOpenChange = (next: boolean) => {
    if (!next && open) requestClose(dirty.current);
  };

  // Radix would put focus back where it was when the frame opened: the Write menu's item, gone with its menu, so
  // the browser's <body>. returnFocus decides instead. Radix calls this a moment after the content has gone; when the
  // whole page has gone too (the app unmounted, as between two tests), there is nothing to return to (`mounted`).
  const onCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    if (mounted.current) returnFocus();
  };
  // Focus leaves as the frame starts to leave, not when it has gone: the sheet is no longer a place to type, and a
  // focus left inside it would fall to <body> for the 200 ms of its exit. A save's entry takes focus after the exit.
  const content = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLDivElement>(null);
  // Task 4.24 review (SPRINT_PLAN 4.24 Done when: no long task over 200 ms after Save): moving focus makes the browser
  // work out the page's styles at once, and in the same task as the close it cost 80 to 130 ms at 4x CPU, inside the
  // save's longest task. Just after the next paint, those styles are already worked out, so the move costs almost
  // nothing. Focus waits one frame in the leaving sheet, whose draft has ended. Reopened before then: nothing moves.
  useEffect(() => {
    if (open) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => returnFocus(content.current, question.current), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [open]);

  const confirm = (
    <AlertDialog open={asking} onOpenChange={setAsking}>
      <AlertDialogContent
        ref={question}
        onCloseAutoFocus={(event) => {
          // Discard: the frame is leaving too, so focus goes where it goes when capture closes. Keep editing: back
          // to the text.
          if (discarding.current) {
            event.preventDefault();
            returnFocus();
          } else if (focusWriting.current) {
            event.preventDefault();
            focusWriting.current();
          } else if (askedFrom.current?.isConnected) {
            event.preventDefault();
            askedFrom.current.focus();
          }
        }}
      >
        <AlertDialogTitle className="font-display text-title">
          {dump
            ? 'Leave these photos out?'
            : editing
              ? 'Discard your changes?'
              : 'Discard this entry?'}
        </AlertDialogTitle>
        <AlertDialogDescription className="text-body text-ink-2">
          {dump
            ? 'Photos not filed yet won’t be added. Any already filed stay in your journal.'
            : editing
              ? // REVIEW #20 (task 4.21): the entry itself stays as it was saved; only the edit goes.
                'Your changes since you opened it will be lost.'
              : // FT-08: the bar says "Draft saved", so "since the last save" read as if nothing would be lost.
                'It isn’t saved yet, so the text, photos and voice notes here will be deleted.'}
        </AlertDialogDescription>
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="secondary">Keep editing</Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button
              variant="danger"
              onClick={() => {
                discarding.current = true;
                discardDraft();
                close();
              }}
            >
              Discard
            </Button>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (isLaptop) {
    return (
      <>
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent
            ref={content}
            aria-labelledby={titleId}
            aria-describedby={undefined}
            arrived={entered}
            onCloseAutoFocus={onCloseAutoFocus}
            className="h-[calc(100dvh-4rem)] max-h-180 w-[calc(100%-4rem)] max-w-240 overflow-hidden"
          >
            <DialogTitle className="sr-only">Write</DialogTitle>
            {body}
          </DialogContent>
        </Dialog>
        {confirm}
      </>
    );
  }

  return (
    <>
      {/* autoFocus: Vaul leaves focus where it was by default; a keyboard user must land inside the sheet (the form
          puts the caret in the text first, task 4.20, and Radix leaves focus that is already inside).
          handleOnly: no drag handle is drawn, so a drag in the text or the photos never pulls the sheet away; Cancel
          and Escape close it, through the same question as the dialog.
          defaultOpen when the empty frame already slid up (MO-03): Vaul then skips its first slide, and still slides
          down when `open` turns false. */}
      <Drawer.Root
        open={open}
        defaultOpen={entered}
        onOpenChange={onOpenChange}
        handleOnly
        repositionInputs={false}
        autoFocus
      >
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-scrim" />
          <Drawer.Content
            ref={content}
            aria-labelledby={titleId}
            aria-describedby={undefined}
            onCloseAutoFocus={onCloseAutoFocus}
            className="fixed inset-x-0 top-0 bottom-0 z-40 flex flex-col bg-page text-ink outline-none md:top-8 md:rounded-t-lg"
          >
            <Drawer.Title className="sr-only">Write</Drawer.Title>
            {body}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
      {confirm}
    </>
  );
}

/**
 * Edit could not read the entry (task 4.21, F-09 edge cases): it was deleted elsewhere ("This memory was deleted"
 * comes from problemMessage for a 404) or the server can't be reached. The bar keeps Cancel, so the sheet closes the
 * usual way; there is nothing to save.
 */
function EditUnavailable({
  titleId,
  message,
  onClose,
}: {
  titleId: string;
  message: string;
  onClose: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-line px-4">
        <Button variant="quiet" className="justify-self-start" onClick={onClose}>
          Cancel
        </Button>
        <h2 id={titleId} className="text-body font-strong">
          Edit entry
        </h2>
      </div>
      <p role="alert" className="px-4 py-4 text-body lg:px-8">
        {message}
      </p>
    </div>
  );
}

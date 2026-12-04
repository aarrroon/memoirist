import { AlertDialog as AlertPrimitive, Dialog as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

// shadcn/ui's dialog and alert dialog (D-13), copied in and rewritten to the tokens (task 4.6). A dialog is centred
// over a scrim that covers everything, the nav included (design.md §10); it traps focus and closes with Escape
// (DESIGN.md §8). The alert dialog is the one that must be answered: capture's keep-or-discard question (D-23).
// Both rise 8 px as they fade in, over a scrim that fades in, and both fade out (DESIGN.md §7, task 4.19). Radix keeps
// them mounted until the fade ends. The rise moves `transform`, so Tailwind's centring `translate` stays put.

export const Dialog = Primitive.Root;
export const DialogTitle = Primitive.Title;
export const DialogDescription = Primitive.Description;

const overlay = 'fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out';
const overlayIn = 'data-[state=open]:animate-fade-in';
const panel =
  'fixed top-1/2 left-1/2 z-40 flex -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg bg-page text-ink shadow-float outline-none data-[state=closed]:animate-fade-out';
const panelIn = 'data-[state=open]:animate-rise-in';

/**
 * The laptop capture dialog's frame; the caller sizes it. `arrived`: its empty frame has already risen in while
 * capture's code loaded (task 4.20, MO-03), so the dialog takes its place without arriving a second time; it still
 * fades out.
 */
export function DialogContent({
  className,
  arrived = false,
  ...props
}: ComponentProps<typeof Primitive.Content> & { arrived?: boolean }) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className={cn(overlay, !arrived && overlayIn)} />
      <Primitive.Content className={cn(panel, !arrived && panelIn, className)} {...props} />
    </Primitive.Portal>
  );
}

export const AlertDialog = AlertPrimitive.Root;
export const AlertDialogTitle = AlertPrimitive.Title;
export const AlertDialogDescription = AlertPrimitive.Description;
export const AlertDialogCancel = AlertPrimitive.Cancel;
export const AlertDialogAction = AlertPrimitive.Action;

/** A small question over everything, capture included: 24 px inside, at most 400 px wide. */
export function AlertDialogContent({
  className,
  ...props
}: ComponentProps<typeof AlertPrimitive.Content>) {
  return (
    <AlertPrimitive.Portal>
      <AlertPrimitive.Overlay className={cn(overlay, overlayIn, 'z-50')} />
      <AlertPrimitive.Content
        className={cn(panel, panelIn, 'z-50 w-[calc(100%-2rem)] max-w-100 gap-4 p-6', className)}
        {...props}
      />
    </AlertPrimitive.Portal>
  );
}

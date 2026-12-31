import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

// The three button styles (DESIGN.md §4 Controls, design.md §8), first needed by the feed's empty and error
// states (task 4.4). All are 44 px tall with full corners and `body` 600: primary is the accent (one on a
// screen), secondary has a 1 px `--control` border, quiet is text only. class-variance-authority (D-13) maps
// the variant name to its classes, so a screen asks for `variant="secondary"` instead of repeating them.
const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-body font-strong',
  {
    variants: {
      variant: {
        // Disabled (capture's Save on an empty entry, task 4.6): no accent, so it doesn't read as the action to take.
        // aria-disabled looks the same: capture's Save while it saves, which keeps focus (task 4.20).
        primary:
          'bg-accent px-4 text-on-accent disabled:bg-surface disabled:text-ink-2 aria-disabled:bg-surface aria-disabled:text-ink-2',
        // Task 4.22 (decision 60): a quiet --surface fill under a pointer that can hover, eased in --duration-quick.
        secondary:
          'border border-control px-4 text-ink transition-colors duration-(--duration-quick) enabled:hover:bg-surface',
        quiet:
          'px-3 text-ink transition-colors duration-(--duration-quick) enabled:hover:bg-surface',
        // Task 4.23 (decision 61, DESIGN.md §4 Controls): the button that confirms a destructive action (Delete,
        // Erase, Discard), filled --danger with --on-danger text. Only inside the question, never as a trigger.
        danger: 'bg-danger px-4 text-on-danger disabled:bg-surface disabled:text-ink-2',
      },
      // A trigger that starts a destructive action (Delete, Erase now, Delete the entry): its words in --danger, in
      // the quiet or secondary style, so it reads as one before it is pressed (decision 61). The question still asks.
      tone: {
        normal: '',
        danger: 'text-danger',
      },
    },
    defaultVariants: { variant: 'secondary', tone: 'normal' },
  },
);

export function Button({
  className,
  variant,
  tone,
  type = 'button',
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, tone }), className)} {...props} />
  );
}

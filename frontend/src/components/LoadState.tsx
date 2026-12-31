import { CloudOff, RefreshCw } from 'lucide-react';
import type { ComponentProps } from 'react';
import { Link } from 'react-router';
import { ApiProblem, problemMessage } from '../api/problem';
import { useRetryFailed } from '../api/retry';
import { useFocusMainWhenGone } from '../lib/dialog';
import { useDelayed } from '../lib/useDelayed';
import { Page } from './Page';
import { Button } from './ui/button';

// Loading and failure for every screen (task 4.9, after the feed's of task 4.4; one block for all since task 4.25,
// DESIGN.md §6 `#error` and §7): nothing for 300 ms, then row shapes in --surface that the content fades in over
// (useOutline); a screen that couldn't load shows the *Can't reach memoirist* block, in the app's own words, with one
// *Try again* (F-14).

/**
 * What a lazily loaded screen shows inside the shell while its code arrives on a cold load (task 4.12, router.tsx).
 * Only a status for screen readers: the chunk is small and local, and an empty column for a moment reads calmer than
 * a spinner that flashes. Without it React Router draws nothing at all, not even the shell, until the chunk arrives.
 */
export function ScreenLoading() {
  return (
    <p role="status" className="sr-only">
      Opening…
    </p>
  );
}

/**
 * A list's outline. Its rows' space is held from the start, so what sits below doesn't jump when the list arrives
 * (design.md §6); the shapes inside are drawn only when `show` says so (useOutline: after 300 ms). A screen that
 * doesn't fade its content in yet leaves `show` out, and the shapes wait their 300 ms here.
 */
export function ListLoading({
  label,
  rows = 3,
  show,
}: {
  label: string;
  rows?: number;
  show?: boolean;
}) {
  const waited = useDelayed(300);
  const shapes = show ?? waited;
  return (
    <div className="flex flex-col">
      <p role="status" className="sr-only">
        {label}
      </p>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden
          data-testid="list-outline"
          className="flex min-h-14 items-center gap-4 border-b border-line"
        >
          {shapes && <div data-testid="outline-shape" className="h-4 w-40 rounded-sm bg-surface" />}
        </div>
      ))}
    </div>
  );
}

/**
 * *Try again* (F-14). When it works, it goes, with the block around it: focus then goes to the screen, #main, instead
 * of falling to <body> (task 4.23, UX-01, decision 15). It is its own component so it notices its own removal.
 */
export function RetryButton({
  onRetry,
  ...props
}: { onRetry: () => void } & Omit<ComponentProps<typeof Button>, 'onClick'>) {
  const pressed = useFocusMainWhenGone();
  return (
    <Button
      onClick={() => {
        pressed();
        onRetry();
      }}
      {...props}
    />
  );
}

/**
 * The *Can't reach memoirist* block (DESIGN.md §6 `#error`, task 4.25, REVIEW.md #47, UX-15): the cloud, the title,
 * one line and *Try again*, the same on every screen. Offline, the line says to check the connection; when the server
 * answered with a failure, its kind picks the friendly sentence (problem.ts). Never technical detail.
 *
 * *Try again* refetches every failed query on the screen at once (api/retry.ts, REVIEW.md #32), so a screen that
 * reads two queries recovers in one press. `onRetry` replaces that only for a screen whose failure isn't a query.
 *
 * `heading` is `h2` under a screen's own heading (Timeline, Eras, You). A screen whose heading comes from what failed
 * to load (a week, an Era, an entry) shows no heading such as "Week" while nothing is known: the block's title is the
 * screen's `h1` and the browser tab's title.
 */
export function LoadError({
  error,
  onRetry,
  heading = 'h2',
}: {
  error: unknown;
  onRetry?: () => void;
  heading?: 'h1' | 'h2';
}) {
  const retryFailed = useRetryFailed();
  const Heading = heading;
  const unreachable = error instanceof ApiProblem && error.kind === 'network';
  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      {heading === 'h1' && <title>Can’t reach memoirist · memoirist</title>}
      <CloudOff size={20} aria-hidden className="text-ink-2" />
      <Heading className="font-display text-title">Can’t reach memoirist</Heading>
      <p className="text-body text-ink-2">
        {unreachable ? 'Check your connection, then try again.' : problemMessage(error)} Anything
        you were writing is still here.
      </p>
      <RetryButton variant="secondary" onRetry={onRetry ?? retryFailed}>
        <RefreshCw size={20} aria-hidden />
        Try again
      </RetryButton>
    </div>
  );
}

/**
 * A week, an Era or an entry that isn't in the journal (404, F-14): "Not here", one line and the way home, like an
 * address no route knows (NotFoundPage). Retrying would get the same answer, so there is no *Try again*.
 */
export function NotHere({ line }: { line: string }) {
  return (
    <Page title="Not here">
      <p className="text-body text-ink-2">{line}</p>
      <Link to="/" className="flex min-h-11 items-center text-body font-strong text-accent">
        Go to your journal
      </Link>
    </Page>
  );
}

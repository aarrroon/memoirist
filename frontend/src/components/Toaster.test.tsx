import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import { notify } from '../lib/notify';
import { useUiStore } from '../stores/ui';
import Toaster from './Toaster';

// The app's one toaster and notify() (task 4.23, REVIEW.md #23, decision 19). Every timer is fake here, so the test
// can step through Sonner's 10 seconds without waiting for them: setTimeout, requestAnimationFrame and Date move only
// when the test moves them.

/** Lets notify()'s lazy import and Sonner's own setTimeout(0) publish run, so the toast is drawn. */
async function settle() {
  await act(async () => {
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(0);
  });
}

/** Moves every fake clock on by `ms`, inside act() so React draws what the timers changed. */
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  // Sonner keeps its toasts in one module-wide store and replays the active ones to the next toaster that mounts.
  toast.dismiss();
  vi.useRealTimers();
  useUiStore.setState({ toaster: false });
});

describe('notify()', () => {
  test('asks the shell for the toaster, which then shows the words', async () => {
    render(<Toaster />);
    notify('Seal extended.');
    expect(useUiStore.getState().toaster).toBe(true);
    await settle();
    expect(screen.getByText('Seal extended.')).toBeInTheDocument();
  });

  test('a toast without an action keeps Sonner’s own few seconds and has no close button', async () => {
    render(<Toaster />);
    notify('Erased.');
    await settle();
    expect(screen.getByText('Erased.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    await wait(5_000);
    expect(screen.queryByText('Erased.')).not.toBeInTheDocument();
  });

  test('a toast with an action stays 10 s, has a close button, and pauses while it has focus', async () => {
    render(<Toaster />);
    const undo = vi.fn();
    notify('Moved to Recently deleted', { action: { label: 'Undo', onClick: undo } });
    await settle();
    const message = () => screen.queryByText('Moved to Recently deleted');
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();

    // TODO(human) PRACTICE: Prove decision 19 with fake timers. The toast must still be there just before 10 s and
    // gone just after; and while its Undo button has focus it must not leave at all, then get its whole 10 s back
    // once focus goes.
    // Hint: wait(ms) moves the fake clocks inside act(). Sonner removes a toast 200 ms after its time is up (its exit),
    // so test "gone" a little after 10 s, never at exactly 10 000 ms. focus() and blur() inside act() fire React's
    // onFocus and onBlur, which lib/toasts.ts holdToasts() answers.
    // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
    await wait(9_900);
    expect(message()).toBeInTheDocument();
    await wait(400);
    expect(message()).not.toBeInTheDocument();

    notify('Moved to Recently deleted', { action: { label: 'Undo', onClick: undo } });
    await settle();
    const button = screen.getByRole('button', { name: 'Undo' });
    act(() => button.focus());
    await wait(30_000);
    expect(message()).toBeInTheDocument();
    act(() => button.blur());
    await wait(9_900);
    expect(message()).toBeInTheDocument();
    await wait(400);
    expect(message()).not.toBeInTheDocument();
    // └── END ANSWER ▲ ──
    expect(undo).not.toHaveBeenCalled();
  });

  test('the action runs once, and the toast goes with it', async () => {
    render(<Toaster />);
    const undo = vi.fn();
    notify('Moved to Recently deleted', { action: { label: 'Undo', onClick: undo } });
    await settle();
    // A plain click: user-event waits on real timers between its steps, which these tests have stopped.
    act(() => screen.getByRole('button', { name: 'Undo' }).click());
    await wait(500);
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Moved to Recently deleted')).not.toBeInTheDocument();
  });

  test('the close button dismisses it early', async () => {
    render(<Toaster />);
    notify('Filed 3 entries', { action: { label: 'Go there', onClick: vi.fn() } });
    await settle();
    act(() => screen.getByRole('button', { name: 'Close' }).click());
    await wait(500);
    expect(screen.queryByText('Filed 3 entries')).not.toBeInTheDocument();
  });
});

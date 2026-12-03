import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useDialog, useOpening } from './dialog';

// Task 4.19 review: the two hooks that keep a dialog opened from state in the page while it fades out (DESIGN.md §7),
// while each opening still starts afresh.

describe('useOpening', () => {
  test('goes up each time the dialog opens, and never as it closes', () => {
    const { result, rerender } = renderHook(({ open }) => useOpening(open), {
      initialProps: { open: false },
    });
    expect(result.current).toBe(0);
    rerender({ open: true });
    expect(result.current).toBe(1);
    // Closing keeps the number, so a dialog keyed by it is not remade and can fade out.
    rerender({ open: false });
    expect(result.current).toBe(1);
    rerender({ open: false });
    expect(result.current).toBe(1);
    rerender({ open: true });
    expect(result.current).toBe(2);
  });

  test('a dialog that starts open counts as opened once', () => {
    const { result } = renderHook(() => useOpening(true));
    expect(result.current).toBe(1);
  });
});

describe('useDialog', () => {
  test('keeps what the dialog was about after it closes, and a new key for each opening', () => {
    const { result } = renderHook(() => useDialog<string>());
    expect(result.current).toMatchObject({ subject: null, open: false, key: 0 });

    act(() => result.current.show('Work'));
    expect(result.current).toMatchObject({ subject: 'Work', open: true, key: 1 });

    act(() => result.current.hide());
    expect(result.current).toMatchObject({ subject: 'Work', open: false, key: 1 });

    act(() => result.current.show('Walks'));
    expect(result.current).toMatchObject({ subject: 'Walks', open: true, key: 2 });
  });
});

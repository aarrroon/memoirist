import { afterEach, expect, test } from 'vitest';
import { useUiStore } from './ui';

afterEach(() => useUiStore.setState({ capture: null }));

test('nothing is open at first', () => {
  expect(useUiStore.getState().capture).toBeNull();
});

test('the Write menu opens one capture view at a time, and closing clears it', () => {
  const { openCapture, closeCapture } = useUiStore.getState();

  openCapture('dump');
  expect(useUiStore.getState().capture).toBe('dump');

  openCapture('page');
  expect(useUiStore.getState().capture).toBe('page');

  closeCapture();
  expect(useUiStore.getState().capture).toBeNull();
});

test('Reply to past you opens capture with the Loot Drop it answers, and closing forgets it (task 4.16)', () => {
  const { openCapture, closeCapture } = useUiStore.getState();

  openCapture('entry', { replyTo: 'entry-letter' });
  expect(useUiStore.getState()).toMatchObject({ capture: 'entry', replyTo: 'entry-letter' });

  closeCapture();
  expect(useUiStore.getState()).toMatchObject({ capture: null, replyTo: null });

  // The Write menu never carries an old target along.
  openCapture('entry');
  expect(useUiStore.getState().replyTo).toBeNull();
});

// Task 4.20 review: a landing says whether the save was a seal (D-10) or a photo dump (no jump), and one let go
// (saved from another screen, or not drawn in time) takes its entry's arriving mark with it, so a reply saved on a
// Loot Drop page doesn't rise in later, when the feed loads it from the server (DESIGN.md §7).
test('a landing carries the seal and the in-place choice, and letting it go drops its arriving mark', () => {
  const { openCapture, closeCapture, markArriving, letGoLanding } = useUiStore.getState();
  openCapture('entry');
  closeCapture({ land: 'sealed', sealed: true });
  expect(useUiStore.getState().landing).toEqual({ id: 'sealed', sealed: true, inPlace: false });

  openCapture('entry');
  markArriving(['reply', 'other']);
  closeCapture({ land: 'reply' });
  expect(useUiStore.getState().landing).toEqual({ id: 'reply', sealed: false, inPlace: false });
  letGoLanding();
  expect(useUiStore.getState().landing).toBeNull();
  expect(useUiStore.getState().arriving).toEqual(['other']);

  // Nothing waiting: nothing changes.
  letGoLanding();
  expect(useUiStore.getState().arriving).toEqual(['other']);
  useUiStore.setState({ arriving: [] });
});

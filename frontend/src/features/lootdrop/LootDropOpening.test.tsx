import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Entry } from '../../api/entries';
import type { EntrySummary } from '../../api/lootDrops';
import { queryKeys } from '../../api/queryKeys';
import { MOTION } from '../../lib/motion';
import { doc, entry, sealedEntry } from '../../test/msw/feed';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';

// A Loot Drop's opening (task 4.28, MO-06, DESIGN.md §7) through the real page and Motion itself: it plays the first
// time the opened Loot Drop is seen, once, and never while it is sealed (D-10); a tap finishes it; under reduced motion
// nothing moves. Motion drives these values from requestAnimationFrame, which jsdom has, so the numbers read here are
// the ones it draws. The strip is shaped as the server sends it: a sealed, deleted or someone else's entry is never in
// it (the backend's OpenedEndpointTest).

const NOW = new Date('2026-11-24T12:47:00Z');
const OPENED_AT = '2026-11-23T22:00:00Z'; // 9:00 am today in Melbourne
const SLOW = { timeout: 20_000 };

const sealed = sealedEntry('entry-letter', '2025-10-27', OPENED_AT);
const opened = entry('entry-letter', '2025-10-27', {
  title: 'Letter to future me',
  contentJson: doc('Tomorrow the big room is mine.'),
  unlockDate: OPENED_AT,
});
const row = { id: opened.id, title: opened.title, unlockDate: OPENED_AT } as EntrySummary;

/** What the server has: one Loot Drop, sealed or opened, and whether it has been seen. */
let journal: { entry: Entry; seen: boolean; marks: number };

beforeAll(async () => {
  await import('./LootDropOpening');
}, 60_000);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  journal = { entry: opened, seen: false, marks: 0 };
  server.use(
    http.get('*/api/v1/entries/opened', () =>
      HttpResponse.json(journal.seen || journal.entry.isLocked ? [] : [row]),
    ),
    http.get('*/api/v1/entries/:id', () => HttpResponse.json(journal.entry)),
    http.post('*/api/v1/entries/:id/mark-seen', () => {
      journal.seen = true;
      journal.marks += 1;
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const words = () => document.querySelector<HTMLElement>('[data-opening-words]');
/** What the moment draws now: the words, and the light's place on the trail (the end of its lit part). */
const frame = () => ({
  opacity: Number(words()?.style.opacity),
  transform: words()?.style.transform ?? '',
  light: document.querySelector('svg path.stroke-accent')?.getAttribute('d')?.split(' ').at(-2),
});
const YOU = '212';
/** The words are in and at rest. Both, because the frame before the last already rounds to an opacity of 1. */
const over = () =>
  waitFor(() => expect(frame()).toMatchObject({ opacity: 1, transform: 'none' }), {
    timeout: 3000,
  });
const settled = () => screen.findByRole('heading', { name: 'Letter to future me' }, SLOW);

describe('the opening', SLOW, () => {
  test('plays the first time the page is seen: the light comes first, then the words', async () => {
    renderApp('/entries/entry-letter');
    await settled();
    // Whole and live from the first frame, but not visible yet, and 8 px low.
    expect(frame()).toMatchObject({ opacity: 0, transform: 'translateY(8px)' });
    expect(screen.getByRole('button', { name: 'Reply to past you' })).toBeEnabled();
    await waitFor(() => expect(frame().light).toBe(YOU), { interval: 10, timeout: 3000 });
    expect(frame().opacity).toBeLessThan(0.5);
    await over();
    expect(journal.marks).toBe(1);
  });

  test('is not played on a second visit, in this tab or from the server’s list', async () => {
    const { router } = renderApp('/entries/entry-letter');
    await settled();
    await over();
    await waitFor(() => expect(journal.seen).toBe(true));

    await act(() => router.navigate('/you'));
    await waitFor(() => expect(words()).toBeNull());
    await act(() => router.navigate('/entries/entry-letter'));
    await settled();
    expect(words()).toBeNull();
    expect(screen.getByRole('img', { name: /It has reached you/ })).toBeInTheDocument();
  });

  test('is not played for a Loot Drop dismissed from the Opened row, nor when the list can’t be read', async () => {
    journal.seen = true;
    const first = renderApp('/entries/entry-letter');
    await settled();
    expect(words()).toBeNull();
    first.unmount();

    server.use(http.get('*/api/v1/entries/opened', () => HttpResponse.error()));
    renderApp('/entries/entry-letter');
    await settled();
    expect(words()).toBeNull();
  });

  test('never starts while it is sealed; when the server opens it on this page, You fills at once', async () => {
    journal.entry = sealed;
    const { queryClient } = renderApp('/entries/entry-letter');
    expect(await screen.findByRole('button', { name: 'Extend the seal' })).toBeInTheDocument();
    // Its hour has passed on this device, and its code is loaded, but the server still says sealed (D-10).
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(words()).toBeNull();
    expect(screen.queryByText('Letter to future me')).toBeNull();
    expect(journal.marks).toBe(0);

    journal.entry = opened;
    // Even when the strip can't say so: this page has just shown it sealed.
    server.use(http.get('*/api/v1/entries/opened', () => HttpResponse.json([])));
    await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.entry('entry-letter') }));
    await settled();
    expect(words()).not.toBeNull();
    // On its opening day the light had already come all the way.
    expect(frame().light).toBe(YOU);
    await over();
    expect(journal.marks).toBe(1);
  });

  test.each([
    ['a tap', () => fireEvent.pointerDown(document.body)],
    ['a key', () => fireEvent.keyDown(document.body, { key: 'Tab' })],
  ])('%s finishes it at once', async (_name, press) => {
    renderApp('/entries/entry-letter');
    await settled();
    expect(frame().opacity).toBe(0);
    press();
    // By the next frame or two, not the 700 ms it had left.
    const from = performance.now();
    await waitFor(() => expect(frame()).toEqual({ opacity: 1, transform: 'none', light: YOU }), {
      interval: 5,
    });
    expect(performance.now() - from).toBeLessThan(MOTION.moment / 2);
  });

  test('under reduced motion the star is drawn arrived and only the words’ opacity changes', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query === '(prefers-reduced-motion: reduce)',
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    renderApp('/entries/entry-letter');
    await settled();
    const frames = [frame()];
    const from = performance.now();
    while (frames.at(-1)?.opacity !== 1 && performance.now() - from < 2000) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      frames.push(frame());
    }
    expect(frames[0]?.opacity).toBe(0);
    expect(frames.at(-1)?.opacity).toBe(1);
    // No frame moves the words or the light, and there is no light front to move.
    expect(new Set(frames.map((seen) => seen.transform))).toEqual(new Set(['none']));
    expect(new Set(frames.map((seen) => seen.light))).toEqual(new Set([YOU]));
    expect(document.querySelector('use[href$="#front"]')).toBeNull();
  });
});

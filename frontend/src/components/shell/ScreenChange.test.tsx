import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fakeBackend } from '../../test/msw/capture';
import { brunswick, detailOf } from '../../test/msw/eras';
import { doc, entry, sealedEntry, week } from '../../test/msw/feed';
import { grampiansWeek } from '../../test/msw/week';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';
import { backOnLaptop } from './places';

// Moving between screens (task 4.27; DESIGN.md §4 Shell and §7; REVIEW.md #13, #16, #28 and #31; the UX run's
// decisions 6, 31 and 32). jsdom runs no CSS animation, so these tests read the class the shell puts on the screen's
// container (index.css's `screen-rise` and `screen-fade`), and Playwright (e2e/motion.spec.ts) watches the real
// frames. The router is a memory router, so Back is router.navigate(-1), as the browser's Back is a POP.

const NOW = new Date('2026-11-24T12:47:00Z');
const LAZY = { timeout: 10_000 };

const walk = entry('entry-walk', '2026-11-18', {
  weeklyLogId: 'week-last',
  title: 'Sunday reset',
  contentJson: doc('Long walk, early night.'),
});
// A sealed Loot Drop as the server sends it (D-10): dates only.
const sealed = sealedEntry('entry-sealed', '2026-11-19', '2027-01-24T22:00:00Z');

// The phone's reduced-motion setting, as a media query the test controls (as lib/motion.test.ts does).
const realMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
function reduceMotion() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) =>
      ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  const backend = fakeBackend();
  backend.state.entries.set(walk.id, walk);
  backend.state.entries.set(sealed.id, sealed);
  server.use(
    ...backend.handlers,
    http.get('*/api/v1/weekly-logs/:id', ({ params }) =>
      HttpResponse.json(
        params.id === grampiansWeek.id
          ? grampiansWeek
          : week('week-last', '2026-11-16', '2026-11-22', [], [walk, sealed]),
      ),
    ),
    http.get('*/api/v1/eras/:id', () => HttpResponse.json(detailOf(brunswick, []))),
  );
});

afterEach(() => {
  vi.useRealTimers();
  if (realMatchMedia) Object.defineProperty(window, 'matchMedia', realMatchMedia);
});

/** The container the shell draws the screen in: <main>'s one child. */
function screenBox(): HTMLElement {
  const box = screen.getByRole('main').firstElementChild;
  if (!(box instanceof HTMLElement)) throw new Error('expected the screen’s container');
  return box;
}

/**
 * The shell's bar. The first banner in the page: Testing Library counts a screen's own <header> (the week's) as one
 * too, though inside <main> it isn't.
 */
function bar(): HTMLElement {
  const [first] = screen.getAllByRole('banner');
  if (!first) throw new Error('expected the shell’s bar');
  return first;
}

/** The links and buttons in the shell's bar, in the order Tab reaches them. */
function barControls(): string[] {
  return [...bar().querySelectorAll('a, button')].map((control) => control.textContent ?? '');
}

describe('the screen’s entrance', { timeout: 20_000 }, () => {
  test('the first screen of a visit plays nothing: nothing moved between screens', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Journal' });
    expect(screenBox()).not.toHaveClass('screen-rise');
    expect(screenBox()).not.toHaveClass('screen-fade');
  });

  test('a step forward rises; Back and Forward only fade; each new screen is a new container', async () => {
    const { router } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Journal' });
    const feed = screenBox();

    await act(() => router.navigate(`/weeks/${grampiansWeek.id}`));
    await screen.findByRole('heading', { level: 1, name: 'Grampians Trip Week' }, LAZY);
    expect(screenBox()).not.toBe(feed);
    expect(screenBox()).toHaveClass('screen-rise');

    await act(() => router.navigate(-1));
    await screen.findByRole('heading', { level: 1, name: 'Journal' });
    expect(router.state.historyAction).toBe('POP');
    expect(screenBox()).toHaveClass('screen-fade');
    expect(screenBox()).not.toHaveClass('screen-rise');

    // Forward is a POP too: the reader has been there, so it only fades.
    await act(() => router.navigate(1));
    await screen.findByRole('heading', { level: 1, name: 'Grampians Trip Week' }, LAZY);
    expect(screenBox()).toHaveClass('screen-fade');
  });

  test('a change of only the query keeps the screen: no new container, no entrance', async () => {
    const { router } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Journal' });
    const feed = screenBox();

    await act(() => router.navigate('/?from=test'));
    expect(screenBox()).toBe(feed);
    expect(screenBox().className).toBe('');
  });

  test('with reduced motion no screen change starts an animation, forward or back', async () => {
    reduceMotion();
    const { router } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Journal' });

    await act(() => router.navigate(`/weeks/${grampiansWeek.id}`));
    await screen.findByRole('heading', { level: 1, name: 'Grampians Trip Week' }, LAZY);
    expect(screenBox().className).toBe('');

    await act(() => router.navigate(-1));
    await screen.findByRole('heading', { level: 1, name: 'Journal' });
    expect(screenBox().className).toBe('');
  });
});

describe('the back link', { timeout: 20_000 }, () => {
  test('after feed → entry, “← Journal” goes back in history, so the feed keeps its place', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Journal' });
    await act(() => router.navigate(`/entries/${walk.id}`));
    await screen.findByRole('heading', { level: 1, name: 'Sunday reset' }, LAZY);

    await user.click(within(bar()).getByRole('link', { name: 'Journal' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    // Back, not a new visit: ScrollRestoration restores a POP's position, and a push would start at the top.
    expect(router.state.historyAction).toBe('POP');
    expect(screenBox()).toHaveClass('screen-fade');
  });

  test('on a deep link it links to the Journal, as it always did', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(`/entries/${walk.id}`);
    await screen.findByRole('heading', { level: 1, name: 'Sunday reset' }, LAZY);

    await user.click(within(bar()).getByRole('link', { name: 'Journal' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(router.state.historyAction).toBe('PUSH');
    expect(screenBox()).toHaveClass('screen-rise');
  });

  test('when the page before is somewhere else (a week), it links rather than going back there', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Journal' });
    await act(() => router.navigate('/weeks/week-last'));
    await screen.findByRole('heading', { level: 1, name: '16–22 Nov 2026' }, LAZY);
    await act(() => router.navigate(`/entries/${walk.id}`));
    await screen.findByRole('heading', { level: 1, name: 'Sunday reset' }, LAZY);

    await user.click(within(bar()).getByRole('link', { name: 'Journal' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(router.state.historyAction).toBe('PUSH');
  });

  test('a Ctrl-click is left to the link (a new tab in a browser), never turned into Back', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Journal' });
    await act(() => router.navigate(`/entries/${walk.id}`));
    await screen.findByRole('heading', { level: 1, name: 'Sunday reset' }, LAZY);

    await user.keyboard('{Control>}');
    await user.click(within(bar()).getByRole('link', { name: 'Journal' }));
    await user.keyboard('{/Control}');

    expect(router.state.location.pathname).toBe(`/entries/${walk.id}`);
    expect(router.state.historyAction).toBe('PUSH');
  });
});

describe('the bar’s one quiet action', { timeout: 20_000 }, () => {
  test('an entry’s Edit follows the back link in the bar', async () => {
    renderApp(`/entries/${walk.id}`);
    await screen.findByRole('heading', { level: 1, name: 'Sunday reset' }, LAZY);
    await screen.findByRole('button', { name: 'Edit' });
    expect(barControls()).toEqual(['Journal', 'Edit']);
  });

  test('a week’s Edit week is in the bar, no longer at its foot beside Close week', async () => {
    renderApp(`/weeks/${grampiansWeek.id}`);
    await screen.findByRole('heading', { level: 1, name: 'Grampians Trip Week' }, LAZY);
    expect(barControls()).toEqual(['Journal', 'Edit week']);
    expect(
      within(screen.getByRole('main')).queryByRole('button', { name: 'Edit week' }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('button', { name: 'Close week' }),
    ).toBeVisible();
  });

  test('an Era’s Edit is in the bar, no longer in its title band', async () => {
    renderApp(`/eras/${brunswick.id}`);
    await screen.findByRole('heading', { level: 1, name: brunswick.title }, LAZY);
    expect(barControls()).toEqual(['Eras', 'Edit']);
  });

  test('a sealed Loot Drop has no action in the bar, and its one block asks to be centred (D-10, UX-07)', async () => {
    renderApp(`/entries/${sealed.id}`);
    await screen.findByRole('button', { name: 'Extend the seal' }, LAZY);
    expect(barControls()).toEqual(['Journal']);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.getByRole('main').querySelector('[data-centred]')).not.toBeNull();
  });

  test('a screen without an action leaves the bar with only its back link', async () => {
    renderApp('/tags');
    await screen.findByRole('heading', { level: 1, name: 'Tags' }, LAZY);
    expect(barControls()).toEqual(['You']);
  });
});

describe('backOnLaptop', () => {
  test('inner screens keep their back link on a laptop; Templates and Recently deleted, places of their own there, don’t', () => {
    const journal = { to: '/', label: 'Journal' };
    const you = { to: '/settings', label: 'You' };
    expect(backOnLaptop({ place: 'journal', back: journal })).toBe(true);
    expect(backOnLaptop({ place: 'eras', back: { to: '/eras', label: 'Eras' } })).toBe(true);
    expect(backOnLaptop({ place: 'you', back: you })).toBe(true);
    expect(backOnLaptop({ place: 'templates', back: you })).toBe(false);
    expect(backOnLaptop({ place: 'deleted', back: you })).toBe(false);
    expect(backOnLaptop({ place: 'journal' })).toBe(false);
  });
});

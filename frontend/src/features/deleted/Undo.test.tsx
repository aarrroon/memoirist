import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import { useUiStore } from '../../stores/ui';
import { deletedHandlers } from '../../test/msw/deleted';
import { server } from '../../test/msw/server';
import { timelineHandlers, timelineJournal, type SeenRequest } from '../../test/msw/timeline';
import { renderApp } from '../../test/render';

// Task 4.23 (decision 20, REVIEW.md #8, F-09): Delete from the feed asks in a question whose Delete is filled
// --danger (decision 61); once the server has it, the entry leaves through leave() and a toast offers Undo, which
// restores it through POST /entries/{id}/restore and brings it back rising in. The stand-in server's journal holds
// an entry in Recently deleted, a sealed Loot Drop in Recently deleted, a live sealed Loot Drop and another user's
// entries (CLAUDE.md, "Before saying a task is done" 3): none of their secrets may show (D-10, D-30).

const SECRETS = /secret|Bob/i;
const LAZY = { timeout: 10_000 };

function serve() {
  const journal = timelineJournal();
  const seen: SeenRequest[] = [];
  server.use(
    ...deletedHandlers(journal, seen),
    ...timelineHandlers(journal, seen),
    http.get('*/api/v1/templates', () => HttpResponse.json([])),
  );
  return { journal, seen };
}

// ── The phone's reduced-motion setting and the Web Animations API, which jsdom lacks ────────────────────────────────

const realMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');

function motionSetting(reduce: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) =>
      ({
        matches: reduce && query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  });
  // Every element can animate, and each animation records what it moved and finishes at once.
  const moved: string[][] = [];
  const animate = vi.fn(function (this: Element, keyframes: Keyframe[]) {
    moved.push(keyframes.flatMap((frame) => Object.keys(frame)));
    return {
      finished: Promise.resolve(),
      cancel: vi.fn(),
      finish: vi.fn(),
    } as unknown as Animation;
  });
  Element.prototype.animate = animate;
  return { animate, moved };
}

afterEach(() => {
  // Sonner keeps its toasts in one module-wide store and replays the active ones to the next toaster that mounts.
  toast.dismiss();
  if (realMatchMedia) Object.defineProperty(window, 'matchMedia', realMatchMedia);
  delete (Element.prototype as Partial<Element>).animate;
  useUiStore.setState({ toaster: false, announcement: null, arriving: [] });
});

async function deleteBlues(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'More actions for Post-trip blues' }));
  const item = await screen.findByRole('menuitem', { name: 'Delete' });
  // Decision 61: the item that starts a destructive action reads as one.
  expect(item).toHaveClass('text-danger');
  await user.click(item);
  const question = await screen.findByRole('alertdialog', { name: 'Delete this entry?' }, LAZY);
  const confirm = within(question).getByRole('button', { name: 'Delete' });
  // ...and the button that confirms it is filled --danger with --on-danger text.
  expect(confirm).toHaveClass('bg-danger', 'text-on-danger');
  await user.click(confirm);
  return question;
}

describe('delete with Undo, from the feed (F-09, decision 20)', { timeout: 20_000 }, () => {
  test('the entry leaves, a toast offers Undo, and Undo brings it back rising in', async () => {
    const { journal, seen } = serve();
    const user = userEvent.setup();
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Post-trip blues' })).toBeVisible();

    await deleteBlues(user);
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Post-trip blues' })).not.toBeInTheDocument(),
    );
    expect(journal.entries.find((e) => e.id === 'entry-blues')!.deletedAt).not.toBeNull();
    expect(await screen.findByText('Moved to Recently deleted', {}, LAZY)).toBeVisible();
    // Its ⋯ went with it, so the screen has focus (decision 15), never <body>.
    await waitFor(() => expect(document.getElementById('main')).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    const back = await screen.findByRole('heading', { name: 'Post-trip blues' }, LAZY);
    expect(
      seen.filter((r) => r.method === 'POST' && r.url.pathname.endsWith('/restore')),
    ).toHaveLength(1);
    expect(journal.entries.find((e) => e.id === 'entry-blues')!.deletedAt).toBeNull();
    // It joins the list as a restored entry: it rises in once (DESIGN.md §7), and the shell says so.
    expect(back.closest('article')).toHaveClass('animate-rise-in');
    expect(screen.getByTestId('announcer')).toHaveTextContent('Restored');
    expect(document.body).not.toHaveTextContent(SECRETS);
  });

  test('an Undo that fails says so in the app’s own words, and the entry stays in Recently deleted', async () => {
    const { journal } = serve();
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: 'Post-trip blues' });
    await deleteBlues(user);
    await screen.findByText('Moved to Recently deleted', {}, LAZY);
    // Another device erased it meanwhile.
    journal.entries.splice(
      journal.entries.findIndex((e) => e.id === 'entry-blues'),
      1,
    );
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText(/This memory was deleted|isn’t here|not here/i)).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Post-trip blues' })).not.toBeInTheDocument();
  });
});

describe('the leaving entry (DESIGN.md §7, "An entry or row leaves")', { timeout: 20_000 }, () => {
  /** Deletes Post-trip blues with every later read of the feed held, so only the leave can take it away. */
  async function deleteWithFeedHeld(user: ReturnType<typeof userEvent.setup>) {
    renderApp('/');
    await screen.findByRole('heading', { name: 'Post-trip blues' });
    server.use(http.get('*/api/v1/feed', () => delay('infinite')));
    await deleteBlues(user);
  }

  test('fades, then closes its gap, and is dropped from the feed before any refetch answers', async () => {
    serve();
    const { moved } = motionSetting(false);
    const user = userEvent.setup();
    await deleteWithFeedHeld(user);
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Post-trip blues', hidden: true }),
      ).not.toBeInTheDocument(),
    );
    // First the fade, then the gap: opacity, then height (leave() in lib/motion.ts).
    expect(moved.some((keys) => keys.includes('opacity'))).toBe(true);
    expect(moved.some((keys) => keys.includes('height'))).toBe(true);
  });

  test('under reduced motion it is removed at once, and nothing on the page animates', async () => {
    serve();
    const { animate } = motionSetting(true);
    const user = userEvent.setup();
    await deleteWithFeedHeld(user);
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Post-trip blues', hidden: true }),
      ).not.toBeInTheDocument(),
    );
    expect(animate).not.toHaveBeenCalled();
  });
});

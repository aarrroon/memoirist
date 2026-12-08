import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { useUiStore } from '../../stores/ui';
import { fakeBackend } from '../../test/msw/capture';
import { doc, entry, photo } from '../../test/msw/feed';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';

// A feed entry's more-actions menu (task 4.21, F-09 and F-06): Open, Edit, Seal as Loot Drop, then Delete. Sealing
// from it turns the entry into its sealed card, with nothing of it left on the page (D-10), and a sealed card has no
// menu at all: its own page keeps only Extend the seal and Delete (F-07). The data is the sample feed, with its sealed
// Loot Drop; Recently deleted and other users' entries never reach the client (the backend's own tests).

const NOW = new Date('2026-11-24T12:47:00Z');
const LAZY = { timeout: 10_000 };
let backend: ReturnType<typeof fakeBackend>;

beforeAll(async () => {
  await Promise.all([import('./SealFromMenu'), import('../capture/CaptureView')]);
}, 60_000);

const open = entry('entry-menu', '2026-11-23', {
  title: 'Market morning',
  contentJson: doc('Figs and coffee, and a secret worth sealing.'),
  tags: [{ id: 'tag-family', name: 'Family', source: 'USER' }],
  media: [photo('media-a', 'entry-menu')],
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  backend = fakeBackend();
  backend.state.entries.set(open.id, open);
  server.use(...backend.handlers);
});

afterEach(() => {
  vi.useRealTimers();
  useUiStore.setState({
    capture: null,
    editing: null,
    opener: null,
    landing: null,
    announcement: null,
    captureShown: false,
  });
});

describe('the more-actions menu', { timeout: 20_000 }, () => {
  test('offers Open, Edit, Seal as Loot Drop and Delete, in that order, with Edit above Delete', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(
      await screen.findByRole('button', { name: 'More actions for Market morning' }),
    );
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Open',
      'Edit',
      'Seal as Loot Drop',
      'Delete',
    ]);
  });

  test('a sealed Loot Drop in the feed has no menu, and so no Edit (D-10, F-07)', async () => {
    renderApp('/');
    const card = await screen.findByRole('article', { name: 'Sealed Loot Drop' });
    expect(within(card).queryByRole('button', { name: /More actions/ })).not.toBeInTheDocument();
    expect(within(card).queryByText('Edit')).not.toBeInTheDocument();
  });

  test('Edit, by keyboard: ⋯, Edit, change, Save, and focus lands on the entry', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const more = await screen.findByRole('button', { name: 'More actions for Market morning' });
    more.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('menuitem', { name: 'Open' });
    // Open has focus first; Edit is the next item.
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
    await user.keyboard('{Enter}');

    const sheet = await screen.findByRole('dialog', { name: 'Edit entry' }, LAZY);
    const title = await within(sheet).findByRole('textbox', { name: 'Title (optional)' });
    await user.click(title);
    await user.keyboard('{End} at Prahran');
    // Save by keyboard: Tab back to it is long, so the form's own Enter in the title field submits it.
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const saved = await screen.findByRole('article', { name: /^Market morning at Prahran/ });
    await waitFor(() => expect(saved).toHaveFocus());
    expect(screen.getByTestId('announcer')).toHaveTextContent('Saved');
    // An edited entry is already in the feed: it takes focus where it is, and never rises in again (task 4.21,
    // DESIGN.md §7: only a new entry arrives), so nothing on screen moves after an edit.
    expect(saved.className).not.toMatch(/animate-|opacity-0/);
    expect(useUiStore.getState().arriving).toEqual([]);
  });

  test('Seal as Loot Drop asks, seals, and the entry becomes its sealed card with nothing of it showing', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByText('Figs and coffee, and a secret worth sealing.');
    await user.click(
      await screen.findByRole('button', { name: 'More actions for Market morning' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Seal as Loot Drop' }));

    const panel = await screen.findByRole('dialog', { name: 'Seal as Loot Drop' }, LAZY);
    await user.click(within(panel).getByRole('radio', { name: /In a month/ }));
    await user.click(within(panel).getByRole('button', { name: 'Seal it' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Seal this Loot Drop?' });
    expect(confirm).toHaveTextContent('Opens Thursday 24 December 2026 at 9:00 am');
    // Task 4.23 (FT-16): the panel's own sentence isn't said again; F-06's "can still be deleted" stays.
    expect(confirm).toHaveTextContent('You can still delete it.');
    expect(confirm).not.toHaveTextContent(/Nobody can open|never shorter/);
    await user.click(within(confirm).getByRole('button', { name: 'Seal it' }));

    // 9:00 am on 24 December in Melbourne (daylight time, +11) is 22:00 UTC on the 23rd.
    await waitFor(() =>
      expect(backend.state.calls).toContainEqual({
        method: 'POST',
        path: '/entries/entry-menu/seal',
        body: { unlockDate: '2026-12-23T22:00:00.000Z' },
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Seal as Loot Drop' })).not.toBeInTheDocument(),
    );
    // The feed now shows two sealed cards (the sample's and this one), and nothing this entry held.
    expect(await screen.findAllByRole('article', { name: 'Sealed Loot Drop' })).toHaveLength(2);
    expect(screen.queryByText('Market morning')).not.toBeInTheDocument();
    expect(screen.queryByText(/a secret worth sealing/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More actions for Market morning/ })).toBeNull();
    // Focus is on the sealed card, and the shell says when it opens.
    const card = document.querySelector('[data-entry-id="entry-menu"]');
    await waitFor(() => expect(card).toHaveFocus());
    expect(card).toHaveAttribute('aria-label', 'Sealed Loot Drop');
    expect(card).not.toHaveTextContent('Family');
    expect(screen.getByTestId('announcer')).toHaveTextContent(
      /^Sealed as a Loot Drop. Opens .*24 Dec/,
    );
  });
});

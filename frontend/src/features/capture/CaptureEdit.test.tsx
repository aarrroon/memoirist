import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Entry } from '../../api/entries';
import { useUiStore } from '../../stores/ui';
import { fakeBackend } from '../../test/msw/capture';
import { doc, entry, photo, sealedEntry } from '../../test/msw/feed';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';
import { readDraft, writeDraft, type Draft } from './draft';

// Edit (task 4.21, F-09) against the fake entry API: capture opens from a feed entry's more-actions menu filled with
// the entry, and Save replaces it with a full PUT (D-26), then the media calls for what was added, removed and
// reordered. The fake PUT clears every field its body leaves out, as the API does, so a field the form forgot to send
// would show up here as lost. The feed it serves still holds the sample's sealed Loot Drop (D-10).

const compress = vi.hoisted(() => vi.fn((file: File) => Promise.resolve(file)));
vi.mock('browser-image-compression', () => ({ default: compress }));

// 23:47 on Tuesday 24 November 2026 in Melbourne. Only Date is faked.
const NOW = new Date('2026-11-24T12:47:00Z');
const LAZY = { timeout: 10_000 };

let backend: ReturnType<typeof fakeBackend>;

beforeAll(async () => {
  await Promise.all([import('./CaptureView'), import('../feed/SealFromMenu')]);
}, 60_000);

// Changing a caption is the point of Edit, so these tests type into the editor. ProseMirror measures the caret as it
// types (to scroll it into view, and to place a click), and jsdom has no layout: these stand-ins answer "nowhere",
// which is enough for typing and selecting by keyboard. Only this file's typing needs them.
beforeAll(() => {
  // Only where jsdom has none, so a real one always wins. `in` asks without reading the method off its object.
  const stub = (target: object, name: string, value: () => unknown) => {
    if (!(name in target)) Object.defineProperty(target, name, { value, configurable: true });
  };
  stub(Range.prototype, 'getClientRects', () => []);
  stub(Range.prototype, 'getBoundingClientRect', () => new DOMRect());
  stub(document, 'elementFromPoint', () => null);
});

/** The entry Edit opens: every field a PUT replaces is set, so a field left out of the PUT would be noticed. */
const saved: Entry = entry('entry-edit', '2026-11-23', {
  weeklyLogId: 'week-2026-11-23',
  title: 'Market morning',
  contentJson: doc('Figs and coffee.'),
  templateId: 'template-night',
  tags: [{ id: 'tag-family', name: 'Family', source: 'USER' }],
  soundtrack: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
  version: 3,
  media: [photo('media-a', 'entry-edit', 0), photo('media-b', 'entry-edit', 1)],
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  backend = fakeBackend();
  backend.state.entries.set(saved.id, saved);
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
  localStorage.clear();
});

/** Opens Edit from the entry's ⋯ menu in the feed, and waits for the form to be filled. */
async function openEdit() {
  const user = userEvent.setup();
  const view = renderApp('/');
  const more = await screen.findByRole('button', { name: 'More actions for Market morning' });
  await user.click(more);
  await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
  const sheet = await screen.findByRole('dialog', { name: 'Edit entry' }, LAZY);
  await within(sheet).findByRole('button', { name: /Memory date/ });
  return { user, sheet, more, ...view };
}

const put = () =>
  backend.state.calls.filter((c) => c.method === 'PUT' && c.path === '/entries/entry-edit');
const editor = (sheet: HTMLElement) => within(sheet).getByRole('textbox', { name: 'Entry text' });

describe('Edit', { timeout: 20_000 }, () => {
  test('opens filled with the entry: title, text, date, template, tags, soundtrack and photos', async () => {
    const { sheet } = await openEdit();
    expect(within(sheet).getByRole('heading', { name: 'Edit entry' })).toBeVisible();
    expect(within(sheet).getByRole('textbox', { name: 'Title (optional)' })).toHaveValue(
      'Market morning',
    );
    expect(editor(sheet)).toHaveTextContent('Figs and coffee.');
    expect(within(sheet).getByRole('button', { name: /Memory date: .*Mon 23 Nov/ })).toBeVisible();
    expect(
      await within(sheet).findByRole('button', { name: 'Template: Night out. Change it' }),
    ).toBeVisible();
    expect(within(sheet).getByRole('button', { name: 'Remove tag Family' })).toBeVisible();
    expect(
      within(sheet).getByRole('button', { name: /Remove the soundtrack/ }),
    ).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Photo 1 of 2. Options' })).toBeVisible();
    expect(within(sheet).getByRole('button', { name: 'Photo 2 of 2. Options' })).toBeVisible();
    // Nothing changed yet, and no draft line: an edit keeps no draft (D-23).
    expect(within(sheet).queryByText(/Draft/)).not.toBeInTheDocument();
  });

  test('a changed caption, an added photo, a removed photo and a reorder all save, with every field sent', async () => {
    const { user, sheet } = await openEdit();
    // The caret opens at the end of the text (task 4.20); a click would put it where jsdom says, at the start.
    await waitFor(() => expect(editor(sheet)).toHaveFocus());
    await user.keyboard(' Sunny.');
    // Take the first photo out, then add one and move it before the photo left.
    await user.click(within(sheet).getByRole('button', { name: 'Photo 1 of 2. Options' }));
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await user.upload(
      within(sheet).getByLabelText('Add photos'),
      new File([new Uint8Array(2048)], 'new.jpg', { type: 'image/jpeg' }),
    );
    await user.click(await within(sheet).findByRole('button', { name: 'Photo 2 of 2. Options' }));
    await user.click(await screen.findByRole('button', { name: 'Move earlier' }));

    await user.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // A full replace with the version read: every field, the unchanged ones too (D-26, D-23).
    expect(put()).toHaveLength(1);
    expect(put()[0]?.body).toEqual({
      version: 3,
      entryDate: '2026-11-23',
      templateId: 'template-night',
      title: 'Market morning',
      contentJson: doc('Figs and coffee. Sunny.'),
      tagIds: ['tag-family'],
      soundtrack: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
    });
    const paths = backend.state.calls.map((c) => `${c.method} ${c.path}`);
    expect(paths).toEqual(
      expect.arrayContaining([
        'PUT /entries/entry-edit',
        'DELETE /media/media-a',
        'POST /entries/entry-edit/media',
        'PUT /entries/entry-edit/media/order',
      ]),
    );
    // The new photo first, then the one kept.
    const order = backend.state.calls.find((c) => c.path === '/entries/entry-edit/media/order');
    expect(order?.body).toEqual({ mediaIds: ['media-new-1', 'media-b'] });
    const stored = backend.state.entries.get('entry-edit');
    expect(stored?.soundtrack).toBe('spotify:track:4uLU6hMCjMI75M1A2tKUQC');
    expect(stored?.tags.map((t) => t.id)).toEqual(['tag-family']);
    expect(stored?.media.map((m) => m.id)).toEqual(['media-new-1', 'media-b']);

    // The feed shows the new caption, and focus is on the entry, not left on <body>.
    const article = await screen.findByRole('article', { name: /^Market morning/ });
    await waitFor(() => expect(article).toHaveTextContent('Figs and coffee. Sunny.'));
    await waitFor(() => expect(article).toHaveFocus());
  });

  test('a stale version keeps every word typed, and offers the latest version (D-23)', async () => {
    const { user, sheet } = await openEdit();
    // Edited on another device after this one read it.
    backend.state.entries.set(saved.id, {
      ...saved,
      title: 'Market morning, from the phone',
      version: 4,
    });
    await waitFor(() => expect(editor(sheet)).toHaveFocus());
    await user.keyboard(' Also bread.');
    await user.click(within(sheet).getByRole('button', { name: 'Save' }));

    expect(
      await within(sheet).findByText(
        'This entry changed somewhere else. Everything you typed is still here.',
      ),
    ).toBeVisible();
    expect(editor(sheet)).toHaveTextContent('Figs and coffee. Also bread.');
    expect(screen.getByRole('dialog', { name: 'Edit entry' })).toBeVisible();

    await user.click(within(sheet).getByRole('button', { name: 'Load the latest version' }));
    await waitFor(() =>
      expect(within(sheet).getByRole('textbox', { name: 'Title (optional)' })).toHaveValue(
        'Market morning, from the phone',
      ),
    );
  });

  test('Cancel with changes asks to discard the changes, and leaves a new entry’s draft alone', async () => {
    const waiting: Draft = {
      kind: 'entry',
      clientId: 'draft-client',
      entryId: null,
      entryVersion: null,
      entryDate: '2026-11-24',
      templateId: null,
      prompts: [],
      title: 'Half a thought',
      content: null,
      tagIds: [],
      savedAt: '2026-11-24T12:40:00.000Z',
    };
    writeDraft(waiting);
    const { user, sheet } = await openEdit();
    await user.clear(within(sheet).getByRole('textbox', { name: 'Title (optional)' }));
    await user.type(within(sheet).getByRole('textbox', { name: 'Title (optional)' }), 'Markets');
    await user.click(within(sheet).getByRole('button', { name: 'Cancel' }));

    const question = await screen.findByRole('alertdialog', { name: 'Discard your changes?' });
    expect(question).toHaveTextContent('Your changes since you opened it will be lost.');
    await user.click(within(question).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(put()).toHaveLength(0);
    // The edit wrote no draft and cleared none: the new entry's is still waiting.
    expect(readDraft()?.title).toBe('Half a thought');
  });

  test('Cancel with nothing changed closes at once, and focus goes back to ⋯', async () => {
    const { user, sheet, more } = await openEdit();
    await user.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(more).toHaveFocus());
  });

  test('taking everything out offers to delete the entry instead (D-23)', async () => {
    const { user, sheet } = await openEdit();
    await user.clear(within(sheet).getByRole('textbox', { name: 'Title (optional)' }));
    await user.click(editor(sheet));
    await user.keyboard('{Control>}a{/Control}{Backspace}');
    for (const name of ['Photo 1 of 2. Options', 'Photo 1 of 1. Options']) {
      await user.click(await within(sheet).findByRole('button', { name }));
      await user.click(await screen.findByRole('button', { name: 'Remove' }));
    }
    expect(within(sheet).getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(
      within(sheet).getByText('Nothing is left in this entry. Delete it instead?'),
    ).toBeVisible();

    const trigger = within(sheet).getByRole('button', { name: 'Delete the entry' });
    // Decision 61: it starts a destructive action, so its words are --danger.
    expect(trigger).toHaveClass('text-danger');
    await user.click(trigger);
    const question = await screen.findByRole('alertdialog', { name: 'Delete this entry?' });
    await user.click(within(question).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(backend.state.calls.map((c) => `${c.method} ${c.path}`)).toContain(
      'DELETE /entries/entry-edit',
    );
    expect(put()).toHaveLength(0);
  });

  test('an entry sealed elsewhere since opens with nothing of it, and can’t be saved (D-10)', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(
      await screen.findByRole('button', { name: 'More actions for Market morning' }),
    );
    // Sealed on another device between the feed's read and Edit's.
    backend.state.entries.set(
      saved.id,
      sealedEntry(saved.id, saved.entryDate, '2027-01-24T22:00:00Z'),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit entry' }, LAZY);
    expect(
      await within(sheet).findByText(
        'This entry is now a sealed Loot Drop, so it can’t be changed.',
      ),
    ).toBeVisible();
    expect(within(sheet).getByRole('textbox', { name: 'Title (optional)' })).toHaveValue('');
    expect(within(sheet).queryByText('Figs and coffee.')).not.toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('an entry deleted elsewhere says so (F-09)', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(
      await screen.findByRole('button', { name: 'More actions for Market morning' }),
    );
    backend.state.entries.delete(saved.id);
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit entry' }, LAZY);
    expect(await within(sheet).findByText('This memory was deleted.')).toBeVisible();
  });
});

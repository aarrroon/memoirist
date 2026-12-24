import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import type { Entry } from '../../api/entries';
import { useUiStore } from '../../stores/ui';
import { fakeBackend } from '../../test/msw/capture';
import { doc, entry, newJob, photo, sealedEntry, uniDays, week } from '../../test/msw/feed';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';

// The entry's own page, /entries/:id (task 4.21; F-09, REVIEW #2, #3 and #27, decisions 16 and 59): Edit is its one
// quiet action at the top right; an untitled entry says its date once, as the heading; the foot says where it lives,
// each name a link; a date-unknown entry has its badge here too; and Delete waits at the end, not under the text.

const NOW = new Date('2026-11-24T12:47:00Z');
const LAZY = { timeout: 10_000 };
let backend: ReturnType<typeof fakeBackend>;

beforeAll(async () => {
  await import('../capture/CaptureView');
}, 60_000);

const untitled: Entry = entry('entry-untitled', '2026-11-17', {
  weeklyLogId: 'week-last',
  media: [photo('media-1', 'entry-untitled'), photo('media-2', 'entry-untitled', 1)],
});
const titled: Entry = entry('entry-titled', '2026-11-18', {
  weeklyLogId: 'week-last',
  title: 'Sunday reset',
  contentJson: doc('Long walk, early night.'),
  templateId: 'template-night',
});
const undated: Entry = entry('entry-undated', '2026-11-24', {
  weeklyLogId: 'week-this',
  dateUnknown: true,
  media: [photo('media-u', 'entry-undated')],
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  backend = fakeBackend();
  for (const e of [untitled, titled, undated]) backend.state.entries.set(e.id, e);
  // The week each entry is filed in, with its Eras, as GET /weekly-logs/{id} sends it. The week holds a sealed Loot
  // Drop too, which the server has already redacted (D-10); it adds nothing to the foot line.
  server.use(
    ...backend.handlers,
    http.get('*/api/v1/weekly-logs/:id', ({ params }) =>
      HttpResponse.json(
        params.id === 'week-last'
          ? week(
              'week-last',
              '2026-11-16',
              '2026-11-22',
              [newJob, uniDays],
              [untitled, titled, sealedEntry('s', '2026-11-19', '2027-01-24T22:00:00Z')],
            )
          : week('week-this', '2026-11-23', '2026-11-29', [], [undated], null),
      ),
    ),
  );
});

afterEach(() => {
  // Sonner replays its still-active toasts to the next toaster that mounts (Undo.test.tsx).
  toast.dismiss();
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

describe('the entry view', { timeout: 20_000 }, () => {
  test('an untitled entry says its date once, as the heading, with no day line (decision 16)', async () => {
    renderApp('/entries/entry-untitled');
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Tuesday 17 November 2026',
    });
    expect(heading).toBeVisible();
    expect(within(screen.getByRole('main')).getAllByText('Tuesday 17 November 2026')).toHaveLength(
      1,
    );
  });

  test('a titled entry has its day line above its title', async () => {
    renderApp('/entries/entry-titled');
    expect(await screen.findByRole('heading', { level: 1, name: 'Sunday reset' })).toBeVisible();
    expect(screen.getByText('Wednesday 18 November 2026')).toBeVisible();
  });

  test('the foot says where it lives, each name a link: its week, its Eras and its template', async () => {
    renderApp('/entries/entry-titled');
    const week = await screen.findByRole('link', { name: 'the week of 16–22 November' });
    expect(week).toHaveAttribute('href', '/weeks/week-last');
    const foot = week.closest('p');
    expect(foot).toHaveTextContent(
      'In the week of 16–22 November, part of New job and Uni Days. Written from the Night out template.',
    );
    expect(within(foot as HTMLElement).getByRole('link', { name: 'New job' })).toHaveAttribute(
      'href',
      '/eras/era-job',
    );
    expect(within(foot as HTMLElement).getByRole('link', { name: 'Uni Days' })).toHaveAttribute(
      'href',
      '/eras/era-uni',
    );
    expect(
      await within(foot as HTMLElement).findByRole('link', { name: 'Night out' }),
    ).toHaveAttribute('href', '/templates');
  });

  test('a week in no Era names only the week', async () => {
    renderApp('/entries/entry-undated');
    const week = await screen.findByRole('link', { name: 'the week of 23–29 November' });
    expect(week.closest('p')).toHaveTextContent(/^In the week of 23–29 November\.$/);
  });

  test('a date-unknown entry shows its badge on its own page too (UX-11, D-34)', async () => {
    renderApp('/entries/entry-undated');
    expect(await screen.findByRole('button', { name: 'Date unknown, fix it' })).toBeVisible();
  });

  test('Edit is at the top, before the photos; Delete is last, after the foot line (decision 59)', async () => {
    renderApp('/entries/entry-untitled');
    const edit = await screen.findByRole('button', { name: 'Edit' });
    // Task 4.27: Edit is the screen's one quiet action in the shell's bar, right after the back link.
    const [bar] = screen.getAllByRole('banner');
    expect([...(bar?.querySelectorAll('a, button') ?? [])].map((c) => c.textContent)).toEqual([
      'Journal',
      'Edit',
    ]);
    const photos = screen.getByRole('group', { name: /Photos/ });
    const foot = await screen.findByRole('link', { name: 'the week of 16–22 November' });
    const remove = screen.getByRole('button', { name: 'Delete entry' });
    // Decision 61 (task 4.23): it reads as destructive before it is pressed.
    expect(remove).toHaveClass('text-danger');
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(edit, photos)).toBe(true);
    expect(follows(foot, remove)).toBe(true);
    // Delete is the page's own last action, no longer the lone one under the text; Edit is in the bar above it.
    expect(
      within(screen.getByRole('main'))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(expect.arrayContaining(['Delete entry']));
  });

  test('Delete entry asks first, then the Journal opens with focus on it and a toast offers Undo (task 4.23)', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/entries/entry-titled');
    await user.click(await screen.findByRole('button', { name: 'Delete entry' }));
    const question = await screen.findByRole('alertdialog', { name: 'Delete this entry?' }, LAZY);
    const remove = within(question).getByRole('button', { name: 'Delete' });
    expect(remove).toHaveClass('bg-danger', 'text-on-danger');
    await user.click(remove);

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(backend.state.entries.has('entry-titled')).toBe(false);
    expect(await screen.findByText('Moved to Recently deleted', {}, LAZY)).toBeVisible();
    // Decision 15: the page that had focus is gone, so the new screen takes it, never <body>.
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus());
  });

  test('Edit opens capture filled with the entry; after Save the page shows it and its heading has focus', async () => {
    const user = userEvent.setup();
    renderApp('/entries/entry-titled');
    const edit = await screen.findByRole('button', { name: 'Edit' });
    await user.click(edit);
    const sheet = await screen.findByRole('dialog', { name: 'Edit entry' }, LAZY);
    const title = await within(sheet).findByRole('textbox', { name: 'Title (optional)' });
    expect(title).toHaveValue('Sunday reset');
    await user.clear(title);
    await user.type(title, 'Sunday, reset');
    await user.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const heading = await screen.findByRole('heading', { level: 1, name: 'Sunday, reset' });
    await waitFor(() => expect(heading).toHaveFocus());
    // Every field went back with the PUT, the template included (D-26).
    const sent = backend.state.calls.find((c) => c.method === 'PUT');
    expect(sent?.body).toMatchObject({ version: 0, templateId: 'template-night' });
    // An edit isn't marked to arrive (DESIGN.md §7: only a new entry rises in), so going back to the feed later
    // doesn't play a rise for an entry that was there all along.
    expect(useUiStore.getState().arriving).toEqual([]);
  });

  test('Cancel with nothing changed puts focus back on Edit', async () => {
    const user = userEvent.setup();
    renderApp('/entries/entry-titled');
    const edit = await screen.findByRole('button', { name: 'Edit' });
    await user.click(edit);
    const sheet = await screen.findByRole('dialog', { name: 'Edit entry' }, LAZY);
    await within(sheet).findByRole('button', { name: /Memory date/ });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(edit).toHaveFocus());
  });
});

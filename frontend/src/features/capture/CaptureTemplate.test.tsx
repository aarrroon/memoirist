import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSONContent } from '@tiptap/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Template } from '../../api/templates';
import { useUiStore } from '../../stores/ui';
import { fakeBackend } from '../../test/msw/capture';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';
import { writeDraft, type Draft } from './draft';

// Task 4.29 (decision 63): a template is rich text. Choosing one in capture puts its document in as written (a
// heading, a list, bold words), above what is already there (D-23, G-07); on save, a prompt left empty goes (D-06) and
// the entry remembers the template. A file of its own, beside CaptureView.test.tsx, which another task changes at the
// same time. The fake backend's feed still holds the sample's sealed Loot Drop (D-10).

const compress = vi.hoisted(() => vi.fn((file: File) => Promise.resolve(file)));
vi.mock('browser-image-compression', () => ({ default: compress }));

// 23:47 on Tuesday 24 November 2026 in Melbourne, as in the other capture tests. Only Date is faked.
const NOW = new Date('2026-11-24T12:47:00Z');

let backend: ReturnType<typeof fakeBackend>;

beforeAll(async () => {
  await import('./CaptureView');
}, 60_000);

const text = (words: string, marks?: JSONContent['marks']): JSONContent =>
  marks ? { type: 'text', text: words, marks } : { type: 'text', text: words };
const p = (words?: string): JSONContent =>
  words ? { type: 'paragraph', content: [text(words)] } : { type: 'paragraph' };
const h = (words: string): JSONContent => ({
  type: 'heading',
  attrs: { level: 2 },
  content: [text(words)],
});
const list = (...items: string[]): JSONContent => ({
  type: 'bulletList',
  content: items.map((item) => ({ type: 'listItem', content: [p(item)] })),
});
const leaveBy7: JSONContent = {
  type: 'paragraph',
  content: [text('Leave by 7', [{ type: 'bold' }])],
};

/** A template as the user wrote it in the template editor: a prompt, then a prompt with a list and a bold line. */
const hike: Template = {
  id: 'template-hike',
  name: 'Hike',
  // JSONContent has an index signature, so it converts to the generated TipTapDocument (an empty-object type).
  contentJson: {
    type: 'doc',
    content: [h('Who came'), h('Packing'), list('Boots', 'Thermos'), leaveBy7],
  } as JSONContent as Template['contentJson'],
  createdAt: '2026-11-20T00:00:00Z',
  updatedAt: '2026-11-20T00:00:00Z',
};

const draft: Draft = {
  kind: 'entry',
  clientId: 'client-template',
  entryId: null,
  entryVersion: null,
  entryDate: '2026-11-24',
  templateId: null,
  prompts: [],
  title: '',
  // Written before the template was chosen (a restored draft, because jsdom can't measure typed editor text well).
  content: { type: 'doc', content: [p('Dumplings on Lygon.')] },
  tagIds: [],
  savedAt: '2026-11-24T12:40:00.000Z',
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  backend = fakeBackend();
  // MSW answers with the first handler that matches, so this template list goes before the fake backend's own.
  server.use(
    http.get('*/api/v1/templates', () => HttpResponse.json([hike])),
    ...backend.handlers,
  );
  writeDraft(draft);
});

afterEach(() => {
  vi.useRealTimers();
  useUiStore.setState({
    capture: null,
    opener: null,
    landing: null,
    announcement: null,
    captureShown: false,
  });
  localStorage.clear();
});

describe('a rich template in capture', { timeout: 20_000 }, () => {
  test('goes in as written, above the text already there, and its empty prompt goes on save', async () => {
    const user = userEvent.setup();
    renderApp('/?write=entry');
    const sheet = await screen.findByRole('dialog', { name: 'New entry' }, { timeout: 10_000 });
    await within(sheet).findByRole('button', { name: /Memory date/ });
    const editor = within(sheet).getByRole('textbox', { name: 'Entry text' });
    expect(editor).toHaveTextContent('Dumplings on Lygon.');

    await user.click(within(sheet).getByRole('button', { name: 'Choose a template' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Hike' }));
    expect(
      await within(sheet).findByRole('button', { name: 'Template: Hike. Change it' }),
    ).toBeVisible();

    // The editor's blocks, top to bottom: the template as written (a line to write on under the bare prompt), then
    // what was already there (G-07).
    const blocks = [...editor.children].map((node) => [node.tagName, node.textContent]);
    expect(blocks).toEqual([
      ['H2', 'Who came'],
      ['P', ''],
      ['H2', 'Packing'],
      ['UL', 'BootsThermos'],
      ['P', 'Leave by 7'],
      ['P', 'Dumplings on Lygon.'],
    ]);
    expect(within(editor).getByText('Leave by 7').tagName).toBe('STRONG');

    await user.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const sent = backend.state.calls.find((c) => c.method === 'POST' && c.path === '/entries');
    // "Who came" was skipped, so it is gone; "Packing" has its list under it, so it stays (D-06).
    expect(sent?.body).toMatchObject({
      templateId: 'template-hike',
      contentJson: {
        type: 'doc',
        content: [h('Packing'), list('Boots', 'Thermos'), leaveBy7, p('Dumplings on Lygon.')],
      },
    });
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSONContent } from '@tiptap/react';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { Template } from '../../api/templates';
import { headingsDoc } from '../../lib/templateDoc';
import { finishExits, playExits } from '../../test/exitAnimations';
import { template } from '../../test/msw/eras';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';

// Task 4.9: the user's templates and the starter gallery (D-06), against MSW. The list is a little server: POST
// adds to it, PUT replaces, DELETE removes, so each test sees the list refetch after a change. Since task 4.29 a
// template is rich text (`contentJson`), written in capture's editor.
let own: Template[];
let requests: { method: string; body: unknown }[];

// These tests type into capture's editor. ProseMirror measures the caret as it types (to scroll it into view, and to
// place a click), and jsdom has no layout: the same stand-ins as CaptureEdit.test.tsx answer "nowhere", which is
// enough for typing and for the toolbar.
beforeAll(async () => {
  // The route is lazy, and its form now brings the editor: load it once, so the first test's findBy doesn't time out.
  await import('./TemplatesPage');
  const stub = (target: object, name: string, value: () => unknown) => {
    if (!(name in target)) Object.defineProperty(target, name, { value, configurable: true });
  };
  stub(Range.prototype, 'getClientRects', () => []);
  stub(Range.prototype, 'getBoundingClientRect', () => new DOMRect());
  stub(document, 'elementFromPoint', () => null);
}, 60_000);

type Body = { id?: string; name: string; contentJson: unknown };

beforeEach(() => {
  own = [template('t-trip', 'Trip day', ['Best moment', 'What I want to remember'])];
  requests = [];
  server.use(
    http.get('*/api/v1/templates', () => HttpResponse.json(own)),
    http.post('*/api/v1/templates', async ({ request }) => {
      const body = (await request.json()) as Body;
      requests.push({ method: 'POST', body });
      const made = template(body.id ?? 'made', body.name, body.contentJson as JSONContent);
      own = [...own, made];
      return HttpResponse.json(made, { status: 201 });
    }),
    http.put('*/api/v1/templates/:id', async ({ request, params }) => {
      const body = (await request.json()) as Body;
      requests.push({ method: 'PUT', body });
      own = own.map((t) =>
        t.id === params.id ? template(t.id, body.name, body.contentJson as JSONContent) : t,
      );
      return HttpResponse.json(own.find((t) => t.id === params.id));
    }),
    http.delete('*/api/v1/templates/:id', ({ params }) => {
      requests.push({ method: 'DELETE', body: params.id });
      own = own.filter((t) => t.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

const p = (text?: string) =>
  text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' };

/** The template's text box inside a dialog: capture's editor, named for a template (task 4.29). */
const textBox = (dialog: HTMLElement) =>
  within(dialog).getByRole('textbox', { name: 'Template text' });

describe('Templates', () => {
  test('lists yours, and offers only the starters you don’t have', async () => {
    own = [
      ...own,
      template('t-letter', 'Dear me', { type: 'doc', content: [p('Dear future me,')] }),
      template('t-blank', 'Blank', { type: 'doc', content: [p()] }),
    ];
    renderApp('/templates');
    const yours = await screen.findByRole('region', { name: 'Yours' });
    expect(within(yours).getByRole('button', { name: /Trip day/ })).toHaveTextContent(
      'Best moment · What I want to remember',
    );
    // Task 4.29: a template with no headings shows its first words; one with no words says so.
    expect(within(yours).getByRole('button', { name: /Dear me/ })).toHaveTextContent(
      'Dear future me,',
    );
    expect(within(yours).getByRole('button', { name: /Blank/ })).toHaveTextContent('No prompts');
    const gallery = screen.getByRole('region', { name: 'Starter gallery' });
    expect(
      within(gallery)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      'Add Spiralling check-in',
      'Add Night out',
      'Add Letter to future me',
      'Add My week',
    ]);
    expect(within(gallery).getByText(/What is on my mind · What I can control/)).toBeVisible();
  });

  test('Add makes an editable copy in one tap, its prompts as headings in the editor', async () => {
    const user = userEvent.setup();
    renderApp('/templates');
    await user.click(await screen.findByRole('button', { name: 'Add Spiralling check-in' }));
    const line = await screen.findByText('Spiralling check-in is in your templates now.');
    expect(line).toBeVisible();
    // Add went with its row: focus goes to the line that says where the template went (task 4.23, UX-01).
    await waitFor(() => expect(line.closest('[role="status"]')).toHaveFocus());
    expect(requests[0]).toMatchObject({
      method: 'POST',
      body: {
        name: 'Spiralling check-in',
        contentJson: headingsDoc(
          'What is on my mind',
          'What I can control',
          'One kind thing for tomorrow',
        ),
      },
    });
    // It is the user's own now: listed under Yours, gone from the gallery, and it opens to be edited.
    const yours = screen.getByRole('region', { name: 'Yours' });
    await user.click(await within(yours).findByRole('button', { name: /Spiralling check-in/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit template' });
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Spiralling check-in');
    const text = textBox(dialog);
    expect(
      within(text).getByRole('heading', { level: 2, name: 'What I can control' }),
    ).toBeVisible();
    expect(within(text).getAllByRole('heading')).toHaveLength(3);
    expect(
      screen.queryByRole('button', { name: 'Add Spiralling check-in' }),
    ).not.toBeInTheDocument();
  });

  test('the template editor saves a heading, bold words and a list (task 4.29)', async () => {
    const user = userEvent.setup();
    renderApp('/templates');
    await user.click(await screen.findByRole('button', { name: 'New' }));
    const dialog = await screen.findByRole('dialog', { name: 'New template' });
    await user.type(within(dialog).getByLabelText('Name'), 'Hike');
    // A new template opens on one empty prompt, so the first words typed are a heading. By keyboard: the Name, the
    // toolbar (one Tab stop), then the text.
    const text = textBox(dialog);
    expect(within(dialog).getByRole('button', { name: 'Heading', pressed: true })).toBeVisible();
    await user.tab();
    expect(within(dialog).getByRole('button', { name: 'Bold' })).toHaveFocus();
    await user.tab();
    expect(text).toHaveFocus();
    await user.keyboard('Packing{Enter}');
    // A toolbar button runs `editor.chain().focus()...`, and TipTap gives the editor focus back in a
    // requestAnimationFrame, not at once: typing before that frame would send the first key to the button. A
    // person can't type within one frame; a loaded test runner can, so each click waits for the text to have focus.
    const clickTool = async (name: string) => {
      await user.click(within(dialog).getByRole('button', { name }));
      await waitFor(() => expect(text).toHaveFocus());
    };
    await clickTool('Bold');
    await user.keyboard('Leave by 7{Enter}');
    await clickTool('Bold');
    await clickTool('List');
    await user.keyboard('Boots');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({ method: 'POST', body: { name: 'Hike' } });
    expect((requests[0]?.body as Body).contentJson).toEqual({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Packing' }] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Leave by 7', marks: [{ type: 'bold' }] }],
        },
        {
          type: 'bulletList',
          content: [{ type: 'listItem', content: [p('Boots')] }],
        },
      ],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Hike/ })).toHaveTextContent('Packing');
  });

  test('a new template holds one empty prompt and no line below it, so a tap anywhere in the box writes a prompt', async () => {
    // StarterKit 3's trailing node would add an empty paragraph after the prompt, and a tap below the prompt would
    // land there: the template's first words would be plain text (found by e2e/f11-template.spec.ts in a browser).
    const user = userEvent.setup();
    renderApp('/templates');
    await user.click(await screen.findByRole('button', { name: 'New' }));
    const dialog = await screen.findByRole('dialog', { name: 'New template' });
    const text = textBox(dialog);
    expect([...text.children].map((child) => child.tagName)).toEqual(['H2']);
    await user.click(text);
    await user.keyboard('Who came');
    expect([...text.children].map((child) => child.tagName)).toEqual(['H2']);
    expect(within(text).getByRole('heading', { level: 2, name: 'Who came' })).toBeVisible();
  });

  test('editing sends the whole document and leaves out a heading with no words', async () => {
    const user = userEvent.setup();
    renderApp('/templates');
    await user.click(await screen.findByRole('button', { name: /Trip day/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit template' });
    const text = textBox(dialog);
    expect(within(text).getByRole('heading', { name: 'Best moment' })).toBeVisible();
    // By keyboard to the text, where the caret starts at the beginning of the first prompt (the editor's first
    // selection). A space then Enter splits that prompt, leaving a heading of only a space above it: a prompt with no
    // words. (Enter alone there would add a paragraph above instead: TipTap's splitBlock.)
    await user.tab();
    await user.tab();
    expect(text).toHaveFocus();
    await user.keyboard(' {Enter}');
    await waitFor(() => expect(within(text).getAllByRole('heading')).toHaveLength(3));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({
      method: 'PUT',
      body: {
        name: 'Trip day',
        contentJson: headingsDoc('Best moment', 'What I want to remember'),
      },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('a template too large to keep says so under the text, and stays open', async () => {
    server.use(
      http.put('*/api/v1/templates/:id', () =>
        HttpResponse.json(
          {
            type: 'urn:memoirist:problem:payload-too-large',
            title: 'Payload too large',
            status: 413,
          },
          { status: 413, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const user = userEvent.setup();
    renderApp('/templates');
    await user.click(await screen.findByRole('button', { name: /Trip day/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit template' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText('This template is too long to save. Shorten the text.'),
    ).toBeVisible();
    // Announced, not only shown: the one alert in the form is the text's error (review of 4.29).
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'This template is too long to save. Shorten the text.',
    );
    expect(screen.getByRole('dialog', { name: 'Edit template' })).toBeVisible();
  });

  test('a link opens a template’s form, or New template, and leaves no trace in the address', async () => {
    const view = renderApp('/templates?template=t-trip');
    const dialog = await screen.findByRole('dialog', { name: 'Edit template' });
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Trip day');
    await waitFor(() => expect(view.router.state.location.search).toBe(''));
    view.unmount();

    renderApp('/templates?template=new');
    expect(await screen.findByRole('dialog', { name: 'New template' })).toBeVisible();
  });

  test('a new template needs a name, and Delete asks first', async () => {
    const user = userEvent.setup();
    renderApp('/templates');
    await user.click(await screen.findByRole('button', { name: 'New' }));
    const dialog = await screen.findByRole('dialog', { name: 'New template' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      within(dialog).getByText('Give the template a name of at most 100 characters.'),
    ).toBeVisible();
    expect(requests).toHaveLength(0);
    await user.keyboard('{Escape}');

    await user.click(await screen.findByRole('button', { name: /Trip day/ }));
    const trigger = await screen.findByRole('button', { name: 'Delete' });
    // Decision 61: --danger words on the trigger, a filled --danger button in the question.
    expect(trigger).toHaveClass('text-danger');
    await user.click(trigger);
    const ask = await screen.findByRole('alertdialog', { name: 'Delete this template?' });
    const confirm = within(ask).getByRole('button', { name: 'Delete template' });
    expect(confirm).toHaveClass('bg-danger', 'text-on-danger');
    await user.click(confirm);
    await waitFor(() => expect(requests).toEqual([{ method: 'DELETE', body: 't-trip' }]));
    // Trip day is a starter, so with the user's copy gone the gallery offers it again.
    expect(await screen.findByRole('button', { name: 'Add Trip day' })).toBeVisible();
  });

  // Task 4.19 review: a dialog fades out as it closes (DESIGN.md §7), so it stays in the page until its closing
  // animation ends, and each opening starts from fresh fields.
  test('New template and Edit template stay while they fade out, and open afresh', async () => {
    playExits();
    const user = userEvent.setup();
    renderApp('/templates');

    await user.click(await screen.findByRole('button', { name: 'New' }));
    const created = await screen.findByRole('dialog', { name: 'New template' });
    await user.type(within(created).getByLabelText('Name'), 'Half-typed');
    await user.keyboard('{Escape}');
    expect(created).toHaveAttribute('data-state', 'closed');
    expect(within(created).getByLabelText('Name')).toHaveValue('Half-typed');
    finishExits();
    expect(created).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New' }));
    const again = await screen.findByRole('dialog', { name: 'New template' });
    expect(within(again).getByLabelText('Name')).toHaveValue('');
    await user.keyboard('{Escape}');
    finishExits();

    await user.click(screen.getByRole('button', { name: /Trip day/ }));
    const edited = await screen.findByRole('dialog', { name: 'Edit template' });
    await user.click(within(edited).getByRole('button', { name: 'Cancel' }));
    expect(edited).toHaveAttribute('data-state', 'closed');
    expect(within(edited).getByLabelText('Name')).toHaveValue('Trip day');
    finishExits();
    expect(edited).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /Trip day/ })).toHaveFocus());
  });
});

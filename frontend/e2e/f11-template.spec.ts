import type { APIRequestContext } from '@playwright/test';
import { expectAccessible } from './axe';
import { DEV_USER, DEV_USER_HEADER, expect, test, uniqueCaption } from './fixtures';

// F-11 Create and use a template (docs/USER_FLOWS.md), task 4.29: a template is rich text, written in capture's
// editor (D-06, decision 63). The test writes one by keyboard alone (a prompt, a list, bold words), checks that the
// server stored those nodes, then chooses it in Write after some text is typed and checks that it went in above that
// text, as written (D-23). The axe helper runs on /templates and on the open form. The template is deleted at the
// end through the API; the entry is erased by the journal fixture.

const headers = { [DEV_USER_HEADER]: DEV_USER };

interface Node {
  type: string;
  text?: string;
  attrs?: { level?: number };
  marks?: { type: string }[];
  content?: Node[];
}

const textOf = (node: Node): string =>
  (node.text ?? '') + (node.content ?? []).map(textOf).join('');

async function deleteTemplate(request: APIRequestContext, id: string | undefined) {
  if (!id) return;
  const gone = await request.delete(`/api/v1/templates/${id}`, { headers });
  expect([204, 404], `DELETE template ${id}`).toContain(gone.status());
}

test('F-11: write a rich template by keyboard, then use it above text already written', async ({
  page,
  request,
}) => {
  const name = uniqueCaption('F-11');
  let templateId: string | undefined;
  try {
    await page.goto('/templates');
    await expect(page.getByRole('heading', { name: 'Yours' })).toBeVisible();
    await expectAccessible(page, 'the Templates screen');

    // New: the form opens on one empty prompt, so the first words typed are a heading.
    await page.getByRole('button', { name: 'New' }).click();
    const form = page.getByRole('dialog', { name: 'New template' });
    await expect(form).toBeVisible();
    await page.waitForTimeout(400);
    await expectAccessible(page, 'a new template');

    await form.getByRole('textbox', { name: 'Name' }).fill(name);
    await form.getByRole('textbox', { name: 'Template text' }).click();
    await page.keyboard.type('Who came');
    await page.keyboard.press('Enter');
    // TipTap's input rule: "- " at the start of a line starts a bullet list. Enter on an empty item leaves it.
    await page.keyboard.type('- Snacks');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ControlOrMeta+b');
    await page.keyboard.type('Pack light');
    await page.keyboard.press('ControlOrMeta+b');

    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/templates') && response.request().method() === 'POST',
    );
    await form.getByRole('button', { name: 'Save' }).click();
    const response = await saved;
    expect(response.status()).toBe(201);
    templateId = ((await response.json()) as { id: string }).id;
    await expect(form).toBeHidden();

    // The server stored the heading, the list and the bold words (validated like an entry's caption, D-05).
    const stored = await request.get(`/api/v1/templates/${templateId}`, { headers });
    const doc = ((await stored.json()) as { contentJson: Node }).contentJson;
    const blocks = doc.content ?? [];
    expect(blocks.map((block) => block.type)).toEqual(['heading', 'bulletList', 'paragraph']);
    expect(textOf(blocks[0]!)).toBe('Who came');
    expect(textOf(blocks[1]!)).toBe('Snacks');
    expect(blocks[2]!.content?.[0]?.marks?.map((mark) => mark.type)).toEqual(['bold']);

    // Its row says its prompt.
    const row = page.getByRole('button', { name: new RegExp(name) });
    await expect(row).toContainText('Who came');

    // Use it: type first, then choose it. It goes in above the line, as written (D-23).
    await page.goto('/?write=entry');
    const text = page.getByRole('textbox', { name: 'Entry text' });
    await expect(text).toBeFocused();
    await page.keyboard.type('Already here.');
    await page.getByRole('button', { name: 'Choose a template' }).click();
    await page.getByRole('menuitem', { name }).click();
    await expect(text.locator('h2')).toHaveText('Who came');
    await expect(text.locator('ul li')).toHaveText('Snacks');
    await expect(text.locator('strong')).toHaveText('Pack light');
    await expect(text.locator(':scope > *').last()).toHaveText('Already here.');

    const posted = page.waitForRequest(
      (sent) => sent.url().endsWith('/api/v1/entries') && sent.method() === 'POST',
    );
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const body = (await posted).postDataJSON() as { templateId: string; contentJson: Node };
    expect(body.templateId).toBe(templateId);
    // The prompt has the list under it, so it counts as answered and stays (D-06).
    expect((body.contentJson.content ?? []).map((block) => block.type)).toEqual([
      'heading',
      'bulletList',
      'paragraph',
      'paragraph',
    ]);
    await expect(text).toBeHidden();
  } finally {
    await deleteTemplate(request, templateId);
  }
});

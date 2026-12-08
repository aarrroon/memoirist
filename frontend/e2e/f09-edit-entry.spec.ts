import type { APIRequestContext, Page } from '@playwright/test';
import { expectAccessible } from './axe';
import {
  DEV_USER,
  DEV_USER_HEADER,
  drawJpeg,
  expect,
  test,
  uniqueCaption,
  type Journal,
} from './fixtures';

// F-09 Edit an entry (docs/USER_FLOWS.md, task 4.21): open a saved entry, change its caption, add a photo and save.
// It runs the whole edit path for real: the fresh read Edit starts from, PUT /entries/{id} as a full replace with the
// version (D-23, D-26), the photo shrunk and uploaded with its copies (D-17, D-43), the order put, and the page and the
// feed showing the result. Then the keyboard path from the feed's more-actions menu. The entries are made through the
// API and erased by the journal fixture afterwards.

const headers = { [DEV_USER_HEADER]: DEV_USER };

/** A caption as the server stores it (D-05): one paragraph. */
const caption = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

/** Makes an entry dated today with a caption and a soundtrack, through the API, for the fixture to erase. */
async function makeEntry(
  request: APIRequestContext,
  journal: Journal,
  text: string,
): Promise<string> {
  const id = crypto.randomUUID();
  const made = await request.post('/api/v1/entries', {
    headers,
    data: {
      id,
      contentJson: caption(text),
      // Not edited by the test: a full replace that forgot it would clear it (D-26).
      soundtrack: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
    },
  });
  expect(made.status()).toBe(201);
  journal.created.push(id);
  return id;
}

interface Stored {
  version: number;
  contentText: string | null;
  soundtrack: string | null;
  media: { purpose: string; thumbnailUrl: string | null }[];
}

async function stored(request: APIRequestContext, id: string): Promise<Stored> {
  const response = await request.get(`/api/v1/entries/${id}`, { headers });
  expect(response.status()).toBe(200);
  return (await response.json()) as Stored;
}

/** Waits until Edit has read the entry and filled the form. */
async function editSheet(page: Page) {
  const sheet = page.getByRole('dialog', { name: 'Edit entry' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('textbox', { name: 'Entry text' })).toBeFocused();
  return sheet;
}

test('F-09: edit a caption and add a photo from the entry’s page', async ({
  page,
  request,
  journal,
}) => {
  const text = uniqueCaption('F-09');
  const id = await makeEntry(request, journal, text);
  const photo = await drawJpeg(page);

  await page.goto(`/entries/${id}`);
  const edit = page.getByRole('button', { name: 'Edit', exact: true });
  await expect(edit).toBeVisible();
  // Decision 59: Edit is the page's action at the top; Delete is last, after where the entry lives.
  await expect(page.getByRole('button', { name: 'Delete entry' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^the week of / })).toBeVisible();
  await expectAccessible(page, 'the entry view');

  await edit.click();
  const sheet = await editSheet(page);
  // The sheet has finished arriving before axe looks (DESIGN.md §7: panel, 250 ms).
  await page.waitForTimeout(400);
  await expectAccessible(page, 'capture in edit mode');
  await expect(sheet.getByRole('textbox', { name: 'Entry text' })).toHaveText(text);

  // The caret opened at the end of the text (task 4.20).
  await page.keyboard.type(' Edited later.');
  await sheet.getByLabel('Add photos').setInputFiles({
    name: 'later.jpg',
    mimeType: 'image/jpeg',
    buffer: photo,
  });
  await expect(
    sheet.getByRole('list', { name: 'Photos' }).getByRole('button', { name: /1 of 1/ }),
  ).toBeVisible();

  const replaced = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' && response.url().endsWith(`/api/v1/entries/${id}`),
  );
  const upload = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().endsWith(`/api/v1/entries/${id}/media`),
  );
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  const put = await replaced;
  expect(put.status()).toBe(200);
  // A full replace with the version Edit read (D-23): 0 for an entry made a moment ago.
  expect(put.request().postDataJSON()).toMatchObject({
    version: 0,
    soundtrack: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
  });
  expect((await upload).status()).toBe(201);

  // The sheet goes, the page shows the new caption and the photo, and focus is on its heading.
  await expect(sheet).toBeHidden();
  await expect(page.getByText(`${text} Edited later.`)).toBeVisible();
  // One photo is no carousel (a group only when there is something to swipe), so it is found in the page's main.
  const image = page.getByRole('main').locator('img').first();
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  const after = await stored(request, id);
  expect(after.contentText).toBe(`${text} Edited later.`);
  expect(after.soundtrack).toBe('spotify:track:4uLU6hMCjMI75M1A2tKUQC');
  expect(after.version).toBe(1);
  expect(after.media).toHaveLength(1);
  expect(after.media[0]?.purpose).toBe('PHOTO');
  expect(after.media[0]?.thumbnailUrl).not.toBeNull();
});

test('F-09 by keyboard: ⋯, Edit, change, Save, and focus lands on the entry in the feed', async ({
  page,
  request,
  journal,
}) => {
  const text = uniqueCaption('F-09 keys');
  const id = await makeEntry(request, journal, text);

  await page.goto('/');
  const entry = page.locator(`article[data-entry-id="${id}"]`);
  await expect(entry).toBeVisible();
  const more = entry.getByRole('button', { name: `More actions for ${text}` });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Open' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused();
  await page.keyboard.press('Enter');

  const sheet = await editSheet(page);
  await page.keyboard.type(' By keyboard.');
  // Back to Save, in the sheet's bar, by Shift+Tab alone: no pointer anywhere in this test.
  const save = sheet.getByRole('button', { name: 'Save', exact: true });
  for (let presses = 0; presses < 12; presses++) {
    if (await save.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Shift+Tab');
  }
  await expect(save).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(sheet).toBeHidden();
  await expect(entry).toContainText(`${text} By keyboard.`);
  await expect(entry).toBeFocused();
  await expect(entry).toBeInViewport();
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  expect((await stored(request, id)).contentText).toBe(`${text} By keyboard.`);
});

// Task 4.23 (decision 20, decision 61, REVIEW.md #8): Delete from the feed, by keyboard alone. The menu's Delete and
// the question's button read as destructive (--danger), the entry leaves, a toast says "Moved to Recently deleted"
// with Undo, and Undo brings it back. Then Recently deleted, where the axe check runs too (decision 44).
test('F-09 delete, then Undo, on the feed, by keyboard', async ({ page, request, journal }) => {
  const text = uniqueCaption('F-09 undo');
  const id = await makeEntry(request, journal, text);

  await page.goto('/');
  const entry = page.locator(`article[data-entry-id="${id}"]`);
  await expect(entry).toBeVisible();
  await expectAccessible(page, 'the feed');
  await entry.getByRole('button', { name: `More actions for ${text}` }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Open' })).toBeFocused();
  const item = page.getByRole('menuitem', { name: 'Delete' });
  // Arrow down to Delete, the last item, checking after each press: a press sent while the menu is still arriving
  // can land before Radix moves the highlight, so a fixed count of three once stopped on *Seal as Loot Drop*.
  for (let presses = 0; presses < 6; presses++) {
    if (await item.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('ArrowDown');
  }
  await expect(item).toBeFocused();
  const danger = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--danger').trim(),
  );
  const rgb = (hex: string) =>
    `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  expect(await item.evaluate((element) => getComputedStyle(element).color)).toBe(rgb(danger));
  await page.keyboard.press('Enter');

  const question = page.getByRole('alertdialog', { name: 'Delete this entry?' });
  await expect(question).toBeVisible();
  const confirm = question.getByRole('button', { name: 'Delete', exact: true });
  expect(await confirm.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
    rgb(danger),
  );
  await expectAccessible(page, 'the delete question');
  // Radix puts focus on Keep it, the safe answer; Tab reaches Delete.
  await expect(question.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  const deleted = page.waitForResponse(
    (response) =>
      response.request().method() === 'DELETE' && response.url().endsWith(`/api/v1/entries/${id}`),
  );
  await page.keyboard.press('Enter');
  expect((await deleted).status()).toBe(204);

  await expect(entry).toHaveCount(0);
  const toast = page.locator('[data-sonner-toast]', { hasText: 'Moved to Recently deleted' });
  await expect(toast).toBeVisible();
  // The ⋯ went with the entry: the screen has focus (decision 15), never <body>.
  await expect(page.locator('#main')).toBeFocused();
  await expectAccessible(page, 'the feed with the delete toast');

  // Sonner's own shortcut takes the keyboard to the toast; Tab reaches Undo.
  await page.keyboard.press('Alt+T');
  const undo = toast.getByRole('button', { name: 'Undo' });
  for (let presses = 0; presses < 4; presses++) {
    if (await undo.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(undo).toBeFocused();
  const restored = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().endsWith(`/api/v1/entries/${id}/restore`),
  );
  await page.keyboard.press('Enter');
  expect((await restored).status()).toBe(200);
  await expect(entry).toBeVisible();
  await expect(entry).toContainText(text);
  expect((await stored(request, id)).contentText).toBe(text);
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);

  // Recently deleted, with its danger styles, passes the axe check too (decision 44).
  await page.goto('/recently-deleted');
  await expect(page.getByRole('heading', { level: 1, name: 'Recently deleted' })).toBeVisible();
  await page.waitForTimeout(400);
  await expectAccessible(page, 'Recently deleted');
});

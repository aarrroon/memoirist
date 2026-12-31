import { DEV_USER, DEV_USER_HEADER, expect, test } from './fixtures';
import { expectAccessible } from './axe';

// F-10 Delete an Era (docs/USER_FLOWS.md, task 4.23, REVIEW.md #7). Deleting an Era used to leave its page saying
// "This isn't here any more" with Try again, and focus on <body>. Now Delete Era opens the Eras list, whose status line
// says what happened and takes focus; Back never returns to the deleted Era. The Era is made through the API and is
// gone at the end (the test deletes it; a failed run deletes it in the clean-up). Its weeks and entries are untouched:
// an Era is only its dates (D-22). The axe check runs on the Eras list (decision 44).

const headers = { [DEV_USER_HEADER]: DEV_USER };

test('F-10: delete an Era, and the Eras list says so', async ({ page, request }) => {
  const name = `F-10 Era ${Date.now()}`;
  const made = await request.post('/api/v1/eras', {
    headers,
    data: { id: crypto.randomUUID(), title: name, startDate: '1990-01-01', pinnedInFeed: false },
  });
  expect(made.status()).toBe(201);
  const era = (await made.json()) as { id: string };
  try {
    await page.goto('/eras');
    await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible();
    await page.waitForTimeout(400);
    await expectAccessible(page, 'the Eras list');

    await page.goto(`/eras/${era.id}`);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Edit Era' });
    await expect(form).toBeVisible();
    await form.getByRole('button', { name: 'Delete', exact: true }).click();
    const question = page.getByRole('alertdialog', { name: 'Delete this Era?' });
    await expect(question).toBeVisible();
    await expectAccessible(page, 'the Delete Era question');
    const removed = page.waitForResponse(
      (response) =>
        response.request().method() === 'DELETE' &&
        response.url().endsWith(`/api/v1/eras/${era.id}`),
    );
    await question.getByRole('button', { name: 'Delete Era' }).click();
    expect((await removed).status()).toBe(204);

    await expect(page).toHaveURL(/\/eras$/);
    const line = page.getByRole('status').filter({
      hasText: `Deleted ${name}. Its weeks and entries are still in your journal.`,
    });
    await expect(line).toBeVisible();
    await expect(line).toBeFocused();
    await expect(page.getByText(/isn’t here/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: new RegExp(name) })).toHaveCount(0);
    await page.waitForTimeout(400);
    await expectAccessible(page, 'the Eras list after a delete');
  } finally {
    // 204 when the test failed before deleting it, 404 when it did.
    const cleanup = await request.delete(`/api/v1/eras/${era.id}`, { headers });
    expect([204, 404]).toContain(cleanup.status());
  }
});

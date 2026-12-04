import type { Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { expect, makeMemories, test } from './fixtures';

// F-08 Browse the feed (docs/USER_FLOWS.md, task 4.22): the ways into an entry (UX-04, FT-13, BM-06) and On this
// day's memories (BM-05). It reads the dev journal as it is; the memories are made through the API for the day the
// test runs and erased by the journal fixture afterwards.

/** The id of every entry the feed draws whole (not as a sealed card) on its first page. */
async function openEntryIds(page: Page): Promise<string[]> {
  await expect(page.locator('article[data-entry-id]').first()).toBeVisible();
  return page
    .locator('article[data-entry-id]:not([aria-label="Sealed Loot Drop"])')
    .evaluateAll((articles) => articles.map((a) => a.getAttribute('data-entry-id') ?? ''));
}

test('F-08: the keyboard reaches every entry’s link, and each opens its entry', async ({
  page,
}) => {
  await page.goto('/');
  const ids = await openEntryIds(page);
  expect(ids.length).toBeGreaterThan(3);

  // Every entry has exactly one link of its own into it: the title, its display title, or an untitled caption.
  for (const id of ids) {
    const links = page.locator(`article[data-entry-id="${id}"] a[href="/entries/${id}"]`);
    await expect(links, `entry ${id} has one link into it`).toHaveCount(1);
  }

  // Tab from the top of the page until every one of those links has had focus.
  const reached = new Set<string>();
  for (let stop = 0; stop < 400 && ids.some((id) => !reached.has(id)); stop += 1) {
    await page.keyboard.press('Tab');
    const href = await page.evaluate(() => document.activeElement?.getAttribute('href') ?? '');
    const match = /^\/entries\/([0-9a-f-]{36})$/.exec(href);
    if (match?.[1]) reached.add(match[1]);
  }
  expect(ids.filter((id) => !reached.has(id))).toEqual([]);

  // Enter on the last one reached opens its page.
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/entries\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('F-08: a tap on a photo opens the entry at that photo; a swipe doesn’t', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  const swipe = page.getByRole('group', { name: /^Photos, \d+ photos$/ }).first();
  await expect(swipe).toBeVisible();
  const id = await swipe.evaluate(
    (element) => element.closest('article')?.getAttribute('data-entry-id') ?? '',
  );
  await swipe.scrollIntoViewIfNeeded();

  // A drag across the photo moves to the next one and opens nothing.
  const box = (await swipe.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 5 });
  await page.mouse.up();
  await expect(swipe.getByRole('img', { name: /^Photo 2 of/ })).toBeVisible();
  await page.waitForTimeout(400);
  expect(new URL(page.url()).pathname).toBe('/');

  // A tap opens the entry on the photo that was showing.
  await swipe.getByRole('img', { name: /^Photo 2 of/ }).click();
  await expect(page).toHaveURL(new RegExp(`/entries/${id}$`));
  const page2 = page.getByRole('group', { name: /^Photos, \d+ photos$/ });
  await expect(page2.getByRole('img', { name: /^Photo 2 of/ })).toBeVisible();
  // The photo shown is the second one: the first isn't even loaded yet (design.md §6). Counted in the DOM, as the
  // slides not shown are aria-hidden and a role query would miss them anyway.
  await expect(page2.locator('img[src]')).toHaveCount(1);
  testInfo.annotations.push({ type: 'entry', description: id });
});

test('F-08: On this day stays open after Back, and a memory says how long ago and leads on', async ({
  page,
  request,
  journal,
}) => {
  const [newest, oldest] = await makeMemories(request, journal);

  await page.goto('/');
  const strip = page.getByRole('region', { name: 'On this day' });
  const row = strip.getByRole('button', { name: /On this day/ });
  await expect(row).toHaveAttribute('aria-expanded', 'false');
  await row.click();
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  await expectAccessible(page, 'the feed with On this day open');

  await strip.getByRole('link', { name: new RegExp(newest!.title) }).click();
  await expect(page.getByRole('heading', { level: 1, name: newest!.title })).toBeVisible();
  await expect(page.getByText('1 year ago', { exact: true })).toBeVisible();
  const next = page.getByRole('link', { name: /Next from this day/ });
  await expect(next).toContainText('Next from this day · 4 years ago');
  await expect(next).toContainText(oldest!.title);
  await expectAccessible(page, 'a memory opened from On this day');

  // Back: the strip is open as it was left.
  await page.goBack();
  await expect(
    page.getByRole('region', { name: 'On this day' }).getByRole('button', { name: /On this day/ }),
  ).toHaveAttribute('aria-expanded', 'true');

  // Forward again, then Next, then the last one leads back to the Journal.
  await page.goForward();
  await page.getByRole('link', { name: /Next from this day/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: oldest!.title })).toBeVisible();
  await expect(page.getByText('4 years ago', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: /Back to the Journal/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('region', { name: 'On this day' }).getByRole('button', { name: /On this day/ }),
  ).toHaveAttribute('aria-expanded', 'true');
});

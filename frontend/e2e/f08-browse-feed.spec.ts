import type { APIRequestContext, Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { DEV_USER, DEV_USER_HEADER, expect, makeMemories, test } from './fixtures';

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

/** The shell's bar: the phone's top bar, or the laptop's back-link row (task 4.27). A screen's own <header> isn't. */
const shellBar = (page: Page) => page.getByRole('banner').first();

// Task 4.27 (BM-07, the UX run's decision 32): "← Journal" pushed a new Journal, which started at the top: 1,800 px
// down the feed became 0. Now it goes back in history when the page before is the Journal, and ScrollRestoration puts
// the reader back where they were.
test('F-08: “← Journal” from an entry goes back to the same place in the feed', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('article[data-entry-id]').first()).toBeVisible();
  // Well down the feed, where the review measured it (or as far as the journal goes), then let photos settle and the
  // next page load.
  await page.evaluate(() => window.scrollTo(0, 1800));
  await page.waitForTimeout(800);
  const place = await page.evaluate(() => window.scrollY);
  expect(place).toBeGreaterThan(600);

  // An open entry's own link that is on screen, clear of the sticky bars, so the click doesn't scroll.
  const href = await page
    .locator('article[data-entry-id]:not([aria-label="Sealed Loot Drop"]) a[href^="/entries/"]')
    .evaluateAll(
      (links) =>
        links
          .find((link) => {
            const box = link.getBoundingClientRect();
            return box.top >= 120 && box.bottom <= innerHeight - 80;
          })
          ?.getAttribute('href') ?? '',
    );
  expect(href, 'an entry’s link on screen').not.toBe('');
  await page.locator(`article[data-entry-id] a[href="${href}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await shellBar(page).getByRole('link', { name: 'Journal' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(place);
  // It went back rather than to a new Journal: Forward still leads to the entry.
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

/** A week with an open entry and a sealed one, the open entry, the sealed one and an Era, from the dev journal. */
async function innerScreens(request: APIRequestContext) {
  const headers = { [DEV_USER_HEADER]: DEV_USER };
  const feed = (await (await request.get('/api/v1/feed?page=0&size=20', { headers })).json()) as {
    items: { id: string; entries: { id: string; isLocked: boolean }[] }[];
  };
  const week = feed.items.find(
    (w) => w.entries.some((e) => e.isLocked) && w.entries.some((e) => !e.isLocked),
  );
  const eras = (await (await request.get('/api/v1/eras', { headers })).json()) as { id: string }[];
  if (!week || !eras[0])
    throw new Error('The dev journal needs its sample content (DEVELOPMENT.md)');
  return {
    week: week.id,
    open: week.entries.find((e) => !e.isLocked)!.id,
    sealed: week.entries.find((e) => e.isLocked)!.id,
    era: eras[0].id,
  };
}

// Task 4.27 (UX-09, decision 31; DESIGN.md §4 Shell): every inner screen has its bar at both widths, the back link
// first and then at most the screen's one quiet action; a sealed Loot Drop has none (D-10). Each passes axe, except
// that the week's axe check belongs to task 4.25's spec, which first fixes its entry rows' names (they predate 4.27:
// `label-content-name-mismatch`, the visible "Tue 1" is not in the row's label).
test('F-08: inner screens show their back link and one action in the bar, and pass axe', async ({
  page,
  request,
}, testInfo) => {
  const laptop = testInfo.project.name === 'laptop';
  const { week, open, sealed, era } = await innerScreens(request);
  const screens = [
    { path: `/weeks/${week}`, bar: ['Journal', 'Edit week'], axe: false },
    { path: `/entries/${open}`, bar: ['Journal', 'Edit'], axe: true },
    { path: `/entries/${sealed}`, bar: ['Journal'], axe: true },
    { path: `/eras/${era}`, bar: ['Eras', 'Edit'], axe: true },
    // Templates sits inside You on a phone; on a laptop the side nav lists it as a place of its own, so no back link.
    { path: '/templates', bar: laptop ? null : ['You'], axe: true },
  ];
  for (const { path, bar, axe } of screens) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
    if (bar) {
      await expect(shellBar(page)).toBeVisible();
      await expect(shellBar(page).locator('a, button')).toHaveText(bar);
    } else {
      await expect(page.locator('header').first()).toBeHidden();
    }
    if (axe) await expectAccessible(page, path);
  }

  // On a laptop the sealed Loot Drop is one block centred in the space right of the side nav (UX-07, design.md §10).
  if (laptop) {
    await page.goto(`/entries/${sealed}`);
    const block = page.locator('main [data-centred]');
    await expect(block).toBeVisible();
    const margins = await block.evaluate((element) => {
      const box = element.getBoundingClientRect();
      // The side nav is the shell's <aside>, 264 px wide from `lg`.
      const nav = document.querySelector('aside')?.getBoundingClientRect().right ?? 0;
      return {
        left: Math.round(box.left - nav),
        right: Math.round(innerWidth - box.right),
        width: box.width,
      };
    });
    expect(margins.width).toBeLessThanOrEqual(640);
    expect(Math.abs(margins.left - margins.right)).toBeLessThanOrEqual(1);
  }
});

import type { Locator, Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { expect, test } from './fixtures';

// Lists and screens: the small fixes (task 4.25), in a real browser, because jsdom draws no CSS: no breakpoints, no
// boxes, no animations. Against the dev journal's own content, read only: nothing here creates or changes anything.
// - axe on the Timeline, Eras, an Era, a week, You and the offline screen, at both widths (the UX run's decision 44);
// - the one *Can't reach memoirist* block, whose single *Try again* brings back a screen of two queries (REVIEW.md
//   #32, #47);
// - the Recently deleted row: the Timeline's last row on a phone, none on a laptop (decision 62, REVIEW.md #43);
// - the week's Era link is a 44 px row (REVIEW.md #40); the last tag chip rests on the gutter (REVIEW.md #41);
// - an outline turns into the list with a quick fade, opacity only, and at once under reduced motion (REVIEW.md #34).

const API = '**/api/v1/**';
const CANT_REACH = 'Can’t reach memoirist';

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;

/** Waits until the screen has stopped fetching and its fades are over, so axe reads the settled page. */
async function settled(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
}

/** The one block a screen shows when it couldn't load (LoadState.tsx). */
const cantReach = (page: Page) => page.getByRole('alert').filter({ hasText: CANT_REACH });

test('axe passes on the Timeline, Eras, an Era, a week and You', async ({ page }) => {
  await page.goto('/entries');
  await expect(page.getByRole('heading', { level: 1, name: 'Timeline' })).toBeVisible();
  await expect(page.locator('main a[href^="/entries/"]').first()).toBeVisible();
  await settled(page);
  await expectAccessible(page, 'the Timeline');

  await page.goto('/eras');
  await expect(page.getByRole('heading', { level: 1, name: 'Eras' })).toBeVisible();
  const era = page.locator('main a[href^="/eras/"]').first();
  await expect(era).toBeVisible();
  await settled(page);
  await expectAccessible(page, 'the Eras list');

  await era.click();
  await expect(page).toHaveURL(/\/eras\/[0-9a-f-]+$/);
  const week = page.locator('main a[href^="/weeks/"]').first();
  await expect(week).toBeVisible();
  await settled(page);
  await expectAccessible(page, 'an Era');

  await week.click();
  await expect(page).toHaveURL(/\/weeks\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await settled(page);
  await expectAccessible(page, 'a week');

  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 2, name: 'About you' })).toBeVisible();
  await settled(page);
  await expectAccessible(page, 'You');
});

test.describe('offline', () => {
  // Network failures are retried a few times before the block shows (queryClient.ts), so it may take a while.
  const SLOW = { timeout: 30_000 };

  test('every screen shows the one block, and axe passes on it', async ({ page }) => {
    await page.route(API, (route) => route.abort('internetdisconnected'));

    await page.goto('/');
    await expect(cantReach(page)).toBeVisible(SLOW);
    await settled(page);
    await expectAccessible(page, 'the offline feed');

    // A screen whose heading comes from what failed: no "Week" heading, the block's title is the h1.
    await page.goto('/weeks/00000000-0000-0000-0000-000000000000');
    await expect(cantReach(page)).toBeVisible(SLOW);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(CANT_REACH);
    await expect(page.getByRole('heading', { name: 'Week', exact: true })).toHaveCount(0);
    await expectAccessible(page, 'an offline week');

    await page.goto('/entries');
    await expect(cantReach(page)).toBeVisible(SLOW);
    await expect(page.getByRole('heading', { level: 1, name: 'Timeline' })).toBeVisible();
    await expectAccessible(page, 'the offline Timeline');
  });

  test('one Try again brings the Timeline back, though both its queries failed', async ({
    page,
  }) => {
    const failed: string[] = [];
    await page.route(API, async (route) => {
      failed.push(new URL(route.request().url()).pathname);
      await route.abort('internetdisconnected');
    });
    await page.goto('/entries');
    const block = cantReach(page);
    await expect(block).toBeVisible(SLOW);
    await settled(page);
    // Both the list and the user (for the timezone) failed: before task 4.25 this needed two presses.
    expect(failed).toContain('/api/v1/users/me');
    expect(failed).toContain('/api/v1/entries');

    await page.unroute(API);
    await block.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('main a[href^="/entries/"]').first()).toBeVisible();
    await expect(cantReach(page)).toHaveCount(0);
    // The button went with the block; focus went to the screen, not <body> (task 4.23).
    await expect(page.locator('#main')).toBeFocused();
  });
});

test('the Recently deleted row: the Timeline’s last row on a phone, none on a laptop', async ({
  page,
}) => {
  await page.goto('/entries');
  const main = page.getByRole('main');
  await expect(main.locator('a[href^="/entries/"]').first()).toBeVisible();
  const row = main.getByRole('link', { name: 'Recently deleted' });

  // Scroll to the foot until the last page has loaded (the foot loads the next page as it comes into view).
  const more = main.getByRole('button', { name: 'Show earlier entries' });
  for (let i = 0; i < 20 && (await more.count()) > 0; i += 1) {
    await more.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
  }
  await settled(page);

  if (!isPhone(page)) {
    // The side nav's foot item is the way there (design.md §10: a rail never repeats the column).
    await expect(row).toBeHidden();
    await expect(
      page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Recently deleted' }),
    ).toBeVisible();
    return;
  }

  await expect(row).toBeVisible();
  // The very last link of the screen, 32 px (a section's space, design.md §1) below the list.
  const hrefs = await main
    .locator('a[href]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(hrefs.at(-1)).toBe('/recently-deleted');
  const gap = await row.evaluate(
    (link) =>
      link.getBoundingClientRect().top -
      (link.previousElementSibling?.getBoundingClientRect().bottom ?? Number.NaN),
  );
  expect(gap).toBeCloseTo(32, 0);
});

test('a week’s Era link is a 44 px row', async ({ page }) => {
  await page.goto('/eras');
  await page.locator('main a[href^="/eras/"]').first().click();
  await page.locator('main a[href^="/weeks/"]').first().click();
  await expect(page).toHaveURL(/\/weeks\/[0-9a-f-]+$/);
  // A week opened from its Era is in that Era, so its line has the link.
  const link = page.locator('main header a[href^="/eras/"]').first();
  await expect(link).toBeVisible();
  const box = await link.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
});

test.describe('the tag chips on a phone', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 768, 'the chip row scrolls only below md');

  /** How far the last chip ends from the screen's right edge, and whether the row scrolls at all. */
  const lastChipGap = (chips: Locator) =>
    chips.evaluate((row) => {
      const last = row.lastElementChild?.getBoundingClientRect();
      return {
        scrolls: row.scrollWidth > row.clientWidth,
        gap: last ? window.innerWidth - last.right : Number.NaN,
      };
    });

  test('the last chip ends 16 px from the edge, scrolled to the end or brought into view', async ({
    page,
  }) => {
    await page.goto('/entries');
    const chips = page.getByRole('group', { name: 'Filter by tag' });
    await expect(chips.getByRole('button').nth(1)).toBeVisible();
    await settled(page);

    // Scrolled to the end by hand.
    await chips.evaluate((row) => row.scrollTo({ left: row.scrollWidth, behavior: 'instant' }));
    const scrolled = await lastChipGap(chips);
    test.skip(!scrolled.scrolls, 'the dev journal’s tags fit on one screen: nothing to scroll');
    expect(scrolled.gap).toBeCloseTo(16, 0);

    // Chosen, then the page opened again at that tag: the row brings the chip into view itself (scrollIntoView).
    await chips.getByRole('button').last().click();
    await expect(page).toHaveURL(/\?tag=/);
    await page.reload();
    await expect(chips.getByRole('button').last()).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(400);
    expect((await lastChipGap(chips)).gap).toBeCloseTo(16, 0);
  });
});

/** Runs in the page before its scripts: notes every animation and what it animates, each frame. */
function watchAnimations() {
  const seen = new WeakSet<Animation>();
  const notes: { name: string; properties: string[]; end: number }[] = [];
  (window as unknown as { __animations: typeof notes }).__animations = notes;
  const meta = new Set(['offset', 'computedOffset', 'easing', 'composite']);
  const tick = () => {
    for (const animation of document.getAnimations()) {
      if (seen.has(animation)) continue;
      seen.add(animation);
      const effect = animation.effect as KeyframeEffect | null;
      if (!effect) continue;
      notes.push({
        name: animation instanceof CSSAnimation ? animation.animationName : 'other',
        properties: [
          ...new Set(
            effect
              .getKeyframes()
              .flatMap((frame) => Object.keys(frame).filter((k) => !meta.has(k))),
          ),
        ],
        end: Number(effect.getComputedTiming().endTime),
      });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const MOVES = ['transform', 'translate', 'scale', 'rotate'];

/** Holds the Timeline's list for a second, so its outline shows, then lets it through. */
async function slowTimeline(page: Page) {
  await page.route(
    (url) => url.pathname === '/api/v1/entries',
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await route.continue();
    },
  );
}

test.describe('an outline turning into the list', () => {
  test('fades in, opacity only, once the outline was shown', async ({ page }) => {
    await page.addInitScript(watchAnimations);
    await slowTimeline(page);
    await page.goto('/entries');
    await expect(page.getByTestId('outline-shape').first()).toBeVisible();
    const first = page.locator('main a[href^="/entries/"]').first();
    await expect(first).toBeVisible();
    // The list's wrapper carries the fade, and the fade moves nothing.
    await expect(page.locator('main .animate-fade-in').first()).toBeAttached();
    await page.waitForTimeout(400);
    const notes = await page.evaluate(
      () =>
        (window as unknown as { __animations: { name: string; properties: string[] }[] })
          .__animations,
    );
    const fade = notes.filter((note) => note.name === 'fade-in');
    expect(fade.length).toBeGreaterThan(0);
    for (const note of fade) expect(note.properties).toEqual(['opacity']);
  });

  test.describe('under reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('the outline is swapped at once: no fade, and nothing moves', async ({ page }) => {
      await page.addInitScript(watchAnimations);
      await slowTimeline(page);
      await page.goto('/entries');
      await expect(page.getByTestId('outline-shape').first()).toBeVisible();
      await expect(page.locator('main a[href^="/entries/"]').first()).toBeVisible();
      await page.waitForTimeout(400);
      await expect(page.locator('main .animate-fade-in')).toHaveCount(0);
      const notes = await page.evaluate(
        () =>
          (window as unknown as { __animations: { properties: string[]; end: number }[] })
            .__animations,
      );
      // index.css cuts any animation that remains to 0.01 ms; nothing that moves lasts longer.
      const moving = notes.filter(
        (note) => note.end > 1 && note.properties.some((property) => MOVES.includes(property)),
      );
      expect(moving).toEqual([]);
    });
  });
});

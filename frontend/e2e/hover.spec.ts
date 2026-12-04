import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Hover highlights and the hand pointer (task 4.22, the UX run's decision 60, DESIGN.md §4 Controls). A real browser
// is needed: jsdom applies no CSS. On a laptop, everything tappable shows the hand, and the shared pieces answer the
// pointer with a token fill or an underline. On a phone, a tap leaves no fill behind, because Tailwind's `hover:` and
// the `hover-row` utility apply only where the pointer can hover.

/** What the base rule in index.css covers (decision 60). */
const TAPPABLE = [
  'button:not(:disabled):not([aria-disabled="true"])',
  'a[href]',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="menuitem"]:not([data-disabled])',
  '[role="menuitemradio"]:not([data-disabled])',
  '[role="tab"]',
  'summary',
  'label:has(input[type="radio"]:not(:disabled))',
  'label:has(input[type="checkbox"]:not(:disabled))',
].join(', ');

/** Every visible tappable thing on the page whose cursor isn't the hand, named so a failure says which. */
async function withoutHand(page: Page): Promise<string[]> {
  return page.evaluate((selector) => {
    const shown = (element: Element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden';
    };
    return [...document.querySelectorAll(selector)]
      .filter(shown)
      .filter((element) => getComputedStyle(element).cursor !== 'pointer')
      .map(
        (element) =>
          `${element.tagName.toLowerCase()} "${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 30)}": ${getComputedStyle(element).cursor}`,
      );
  }, TAPPABLE);
}

/** The visible fill of an element, or of its ::before (the `hover-row` utility), and its underline. */
async function look(target: Locator) {
  return target.evaluate((element) => {
    const own = getComputedStyle(element);
    const before = getComputedStyle(element, '::before');
    return {
      background: own.backgroundColor,
      before: before.backgroundColor,
      decoration: own.textDecorationLine,
    };
  });
}

/** Hovers, waits out the `quick` colour change, and reads the look again. */
async function hovered(page: Page, target: Locator) {
  await target.hover();
  await page.waitForTimeout(300);
  return look(target);
}

test.describe('on a laptop', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'laptop only: a phone has no hover');

  test('everything tappable shows the hand, on the feed, the Timeline, You, an Era and a menu', async ({
    page,
  }) => {
    for (const path of ['/', '/entries', '/settings', '/eras', '/templates', '/tags']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
      await page.waitForLoadState('networkidle');
      expect(await withoutHand(page), `on ${path}`).toEqual([]);
    }

    // The menus: Write's and an entry's more-actions menu items.
    await page.goto('/');
    await page.getByRole('button', { name: 'Write' }).click();
    await expect(page.getByRole('menuitem').first()).toBeVisible();
    expect(await withoutHand(page), 'the Write menu').toEqual([]);
    await page.keyboard.press('Escape');
    await page
      .getByRole('button', { name: /^More actions for/ })
      .first()
      .click();
    await expect(page.getByRole('menuitem', { name: 'Open' })).toBeVisible();
    expect(await withoutHand(page), 'an entry’s menu').toEqual([]);
    await page.keyboard.press('Escape');

    // The radios of Appearance, in You.
    await page.goto('/settings');
    await expect(page.getByRole('radio').first()).toBeAttached();
    const radioLabels = page.locator('label:has(input[type="radio"])');
    expect(await radioLabels.count()).toBeGreaterThan(0);
    expect(await withoutHand(page), 'You, with its radios').toEqual([]);
  });

  test('a nav item, a Timeline row, a chip, a quiet button and a title link answer the pointer', async ({
    page,
  }) => {
    await page.goto('/entries');
    const nav = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Eras' });
    const navBefore = await look(nav);
    expect((await hovered(page, nav)).background).not.toBe(navBefore.background);

    // The current item keeps its own look under the pointer.
    const current = page.getByRole('navigation', { name: 'Main' }).getByRole('link', {
      name: 'Timeline',
    });
    const currentBefore = await look(current);
    expect((await hovered(page, current)).background).toBe(currentBefore.background);

    const row = page.locator('a.hover-row[href^="/entries/"]').first();
    await expect(row).toBeVisible();
    const rowBefore = await look(row);
    expect((await hovered(page, row)).before).not.toBe(rowBefore.before);

    // A tag filter chip: the 44 px button fills its 32 px chip.
    const chip = page.getByRole('button', { name: 'All entries' });
    const face = chip.locator('span').first();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);
    const unselected = page
      .locator('[aria-label="Filter by tag"] button[aria-pressed="false"]')
      .first();
    const target = (await unselected.count()) > 0 ? unselected : chip;
    const targetFace = target.locator('span').first();
    const faceBefore = await look(targetFace);
    await target.hover();
    await page.waitForTimeout(300);
    const faceAfter = await look(targetFace);
    if (target === chip) {
      // Only All entries, which is selected: it keeps its accent fill.
      expect(faceAfter.background).toBe(faceBefore.background);
    } else {
      expect(faceAfter.background).not.toBe(faceBefore.background);
    }
    await expect(face).toBeVisible();

    // A quiet button: the feed's Show earlier weeks, or an entry page's Edit.
    await page.goto('/');
    const firstEntry = page
      .locator('article[data-entry-id]:not([aria-label="Sealed Loot Drop"])')
      .first();
    const id = await firstEntry.getAttribute('data-entry-id');
    await page.goto(`/entries/${id}`);
    const edit = page.getByRole('button', { name: 'Edit', exact: true });
    const editBefore = await look(edit);
    expect((await hovered(page, edit)).background).not.toBe(editBefore.background);

    // A feed title: an underline under the pointer, none before.
    await page.goto('/');
    const title = page.locator('article h3 a').first();
    expect((await look(title)).decoration).toBe('none');
    expect((await hovered(page, title)).decoration).toBe('underline');
  });
});

test.describe('on a phone, with touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  test('a tap leaves no hover fill behind', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'run once, in the phone project');
    // A phone's pointer can't hover, so nothing styled on hover applies.
    expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(false);

    // A settings row: the tap opens its dialog, which Escape closes; the finger was last on the row.
    await page.goto('/settings');
    const row = page.locator('button.hover-row').first();
    await expect(row).toBeVisible();
    const before = await look(row);
    await row.tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.waitForTimeout(300);
    expect(await look(row)).toEqual(before);

    // A quiet button tapped in place.
    await page.goto('/');
    const more = page.getByRole('button', { name: /^More actions for/ }).first();
    const moreBefore = await look(more);
    await more.tap();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await look(more)).toEqual(moreBefore);
  });
});

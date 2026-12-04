import { randomUUID } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { DEV_USER, DEV_USER_HEADER, expect, test, uniqueCaption } from './fixtures';

// F-02 Quick text entry (docs/USER_FLOWS.md), task 4.20: the line logged in seconds that Memorist: Pocket Journal is
// measured by. Write, New entry, type, Save: three presses and the typing, because capture opens with the caret in
// the text. On a week that already holds ten entries the new one is at the week's foot (D-25: a week reads oldest
// first), so the feed must bring it into view and give it focus; and focus must never fall to <body> on the way.
// The phone presses are taps (hasTouch), the laptop's are clicks. The journal fixture erases every entry made here.

test.use({ hasTouch: true });

declare global {
  interface Window {
    /** One sample a frame: whether focus was on <body>, after Save was pressed (watchFocus). */
    __focusOnBody?: boolean[];
  }
}

/** Samples, every frame for two seconds, whether focus has fallen to <body>. */
async function watchFocus(page: Page) {
  await page.evaluate(() => {
    const samples: boolean[] = [];
    window.__focusOnBody = samples;
    const started = performance.now();
    const tick = () => {
      samples.push(document.activeElement === document.body || document.activeElement === null);
      if (performance.now() - started < 2000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Where an entry sits: its top, and the bottom of its week's sticky Era and week line, in viewport pixels. */
async function placeOf(article: Locator) {
  return article.evaluate((element) => {
    const line = element.closest('section')?.firstElementChild;
    return {
      top: element.getBoundingClientRect().top,
      lineBottom: line ? line.getBoundingClientRect().bottom : 0,
      height: window.innerHeight,
    };
  });
}

test('F-02: a quick line takes three presses and the typing, then lands in view with focus', async ({
  page,
  request,
  journal,
}, testInfo) => {
  const phone = testInfo.project.name === 'phone';
  const press = (target: Locator) => (phone ? target.tap() : target.click());
  const headers = { [DEV_USER_HEADER]: DEV_USER };

  // A busy week: ten entries written today, through the API, so the quick line lands below all of them.
  for (let n = 1; n <= 10; n += 1) {
    const id = randomUUID();
    const created = await request.post('/api/v1/entries', {
      headers,
      data: { id, title: `F-02 filler ${n}` },
    });
    expect(created.status(), `filler ${n}`).toBe(201);
    journal.created.push(id);
  }

  await page.goto('/');
  await expect(page.getByRole('article', { name: /^F-02 filler 10,/ })).toBeAttached();
  await expectAccessible(page, 'the feed');

  // 1 and 2: Write, then New entry. Capture opens with the caret in the text, so typing needs no press.
  await press(page.getByRole('button', { name: 'Write' }));
  await press(page.getByRole('menuitem', { name: 'New entry' }));
  const text = page.getByRole('textbox', { name: 'Entry text' });
  await expect(text).toBeFocused();
  await page.waitForTimeout(400);
  await expectAccessible(page, 'open capture');

  const caption = uniqueCaption('F-02');
  await page.keyboard.type(caption);

  // 3: Save. The sheet closes as soon as the save succeeds.
  await watchFocus(page);
  await press(page.getByRole('button', { name: 'Save', exact: true }));
  await expect(text).toBeHidden();

  // The entry, at the foot of a ten-entry week, is in view under its week's line, and has focus.
  const saved = page.getByRole('article', { name: new RegExp(`^${caption},`) });
  await expect(saved).toBeFocused();
  await expect(saved).toBeInViewport();
  const place = await placeOf(saved);
  expect(place.top).toBeGreaterThanOrEqual(place.lineBottom - 1);
  expect(place.top).toBeLessThan(place.height / 2);

  // Focus never fell to <body>, from the press of Save to two seconds later.
  await page.waitForTimeout(2100);
  const samples = await page.evaluate(() => window.__focusOnBody ?? []);
  expect(samples.length).toBeGreaterThan(10);
  expect(samples.filter(Boolean)).toHaveLength(0);
  await expect(page.locator('body')).not.toBeFocused();

  // One entry from capture, plus the ten fillers; the fixture erases all eleven.
  expect(journal.created).toHaveLength(11);
});

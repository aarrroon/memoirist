import type { APIRequestContext, Page } from '@playwright/test';
import {
  DEV_USER,
  DEV_USER_HEADER,
  datedJpeg,
  drawJpeg,
  expect,
  openCapture,
  test,
  uniqueCaption,
  makeMemories,
  todayInMelbourne,
  type Journal,
} from './fixtures';

// Motion (task 4.19, D-44, DESIGN.md §7), in a real browser: jsdom has no CSS animations to watch. Every frame, a
// script in the page writes down each animation it meets (CSS animations, CSS transitions and element.animate alike)
// and the `transform` of each menu, dialog and toast on screen. The tests then check the budget:
// - with reduced motion, nothing moves: no animation of a movement property lasts longer than the 0.01 ms index.css
//   cuts it to, and no menu, dialog, sheet or toast is ever seen at two different places;
// - without it, everything ends within 300 ms, the star's twinkle aside (the one loop, DESIGN.md §5).
// Opening and closing these creates nothing. The toast needs a save, so it seals an entry, which the journal
// fixture erases afterwards.

interface Seen {
  /** The CSS animation's name, `transition: <property>`, or `script` for element.animate. */
  name: string;
  /** When it ends, in ms after it starts: its delay plus its length. Infinity for a loop. */
  end: number;
  /** What it animates. */
  properties: string[];
  /** When it started, on the page's timeline in ms (task 4.20: the saved entry rises only after the sheet left). */
  startedAt: number;
  /** The element it runs on, when that is an entry in the feed (`data-entry-id`), else null. */
  entryId: string | null;
  /** Task 4.27: it runs on the screen's container, <main>'s one child, the shell's entrance for a new screen. */
  screen: boolean;
  /** Task 4.27: it runs on the shell's bars or side nav (a <header> or <nav> outside <main>, or inside one). */
  shell: boolean;
  /** Task 4.28: it runs on a part of the travelling star: the sealing moment, which has its own budget of 600 ms. */
  star: boolean;
}

interface MotionRecord {
  animations: Seen[];
  /** Each watched element's `transform`, one sample a frame while it is visible. */
  transforms: Record<string, string[]>;
  /** Task 4.27: the screen's container (<main>'s one child), one sample a frame: its `transform` and `translate`. */
  screen: string[];
}

declare global {
  interface Window {
    __motion?: MotionRecord;
    /** The swipe track's horizontal position, one sample a frame (trackPositions). */
    __track?: number[];
  }
}

/** Runs in the page before its own scripts: watches every frame until the page goes. */
function watchMotion() {
  const record: MotionRecord = { animations: [], transforms: {}, screen: [] };
  window.__motion = record;
  const seen = new WeakSet<Animation>();
  const watched = '[role="menu"], [role="dialog"], [role="alertdialog"], [data-sonner-toast]';
  const keyFrameFields = new Set(['offset', 'computedOffset', 'easing', 'composite']);
  const tick = () => {
    for (const animation of document.getAnimations()) {
      if (seen.has(animation)) continue;
      seen.add(animation);
      const effect = animation.effect as KeyframeEffect | null;
      if (!effect) continue;
      const properties = new Set(
        effect
          .getKeyframes()
          .flatMap((frame) => Object.keys(frame).filter((key) => !keyFrameFields.has(key))),
      );
      record.animations.push({
        name:
          animation instanceof CSSAnimation
            ? animation.animationName
            : animation instanceof CSSTransition
              ? `transition: ${animation.transitionProperty}`
              : 'script',
        end: Number(effect.getComputedTiming().endTime),
        startedAt: Number(animation.startTime ?? document.timeline.currentTime ?? 0),
        entryId:
          effect.target instanceof Element ? effect.target.getAttribute('data-entry-id') : null,
        screen: effect.target instanceof Element && effect.target.parentElement?.id === 'main',
        // A screen's own <header> (the week's) sits inside <main> and isn't the shell's.
        shell:
          effect.target instanceof Element &&
          !effect.target.closest('main') &&
          effect.target.closest('header, nav') !== null,
        star: effect.target instanceof Element && effect.target.closest('svg') !== null,
        properties: [...properties],
      });
    }
    for (const element of document.querySelectorAll(watched)) {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      // Invisible frames don't count: a toast is placed before it fades in, and under reduced motion a 0.01 ms
      // animation can paint its first frame (the sheet below the screen's edge) before it ends. Neither is seen.
      const offScreen =
        box.bottom <= 0 || box.top >= innerHeight || box.right <= 0 || box.left >= innerWidth;
      if (Number(style.opacity) === 0 || offScreen) continue;
      const name = `${element.getAttribute('role') ?? 'toast'} ${element.getAttribute('aria-label') ?? element.textContent?.slice(0, 24) ?? ''}`;
      // As a matrix, so `none` and the identity matrix (the same place, written two ways) compare equal.
      (record.transforms[name] ??= []).push(new DOMMatrixReadOnly(style.transform).toString());
    }
    const screen = document.getElementById('main')?.firstElementChild;
    if (screen) {
      const style = getComputedStyle(screen);
      record.screen.push(`${new DOMMatrixReadOnly(style.transform).toString()} ${style.translate}`);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function motionSeen(page: Page): Promise<MotionRecord> {
  const record = await page.evaluate(() => window.__motion);
  if (!record) throw new Error('The motion watcher never ran');
  return record;
}

const MOVES = ['transform', 'translate', 'scale', 'rotate'];
const moves = (seen: Seen) => seen.properties.some((property) => MOVES.includes(property));

/**
 * Write → New entry, then the discard question (answered Keep editing, then Discard), and on a phone the seal panel
 * on the way: every menu, dialog and panel 4.19 changed. Waits a little after each step, so each motion is over.
 */
async function openAndCloseEverything(page: Page, phone: boolean) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Write' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: 'New entry' }).click();
  const text = page.getByRole('textbox', { name: 'Entry text' });
  await expect(text).toBeVisible();
  await page.waitForTimeout(400);
  await text.click();
  await page.keyboard.type('Nothing to keep');

  if (phone) {
    await page.getByRole('button', { name: 'Seal', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Seal as Loot Drop' })).toBeVisible();
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Seal as Loot Drop' })).toBeHidden();
    await page.waitForTimeout(400);
  }

  await page.keyboard.press('Escape');
  const question = page.getByRole('alertdialog', { name: 'Discard this entry?' });
  await expect(question).toBeVisible();
  await page.waitForTimeout(400);
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(question).toBeHidden();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page
    .getByRole('alertdialog', { name: 'Discard this entry?' })
    .getByRole('button', { name: 'Discard' })
    .click();
  await expect(text).toBeHidden();
  await page.waitForTimeout(400);
}

/** Seals a new entry for a month, as F-06 does, so the toast that says when it opens appears. */
async function sealForToast(page: Page, phone: boolean) {
  await openCapture(page);
  await page.getByRole('textbox', { name: 'Entry text' }).click();
  await page.keyboard.type(uniqueCaption('Motion toast'));
  if (phone) await page.getByRole('button', { name: 'Seal', exact: true }).click();
  const seal = phone
    ? page.getByRole('dialog', { name: 'Seal as Loot Drop' })
    : page.getByRole('region', { name: 'Seal as Loot Drop' });
  await seal.getByText('In a month').click();
  await seal.getByRole('button', { name: 'Seal it' }).click();
  await page
    .getByRole('alertdialog', { name: 'Seal this Loot Drop?' })
    .getByRole('button', { name: 'Seal it' })
    .click();
  const toast = page.locator('[data-sonner-toast]');
  await expect(toast).toContainText('Sealed as a Loot Drop.');
  await page.waitForTimeout(400);
  return toast;
}

/**
 * A quick line saved from the Write menu, as F-02 does (task 4.20): the sheet (or dialog) leaves, the page jumps to
 * the entry, which rises in and takes focus. Waits until it has focus and every motion is over. Returns its caption.
 */
async function saveQuickLine(page: Page): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Write' }).click();
  await page.getByRole('menuitem', { name: 'New entry' }).click();
  await expect(page.getByRole('textbox', { name: 'Entry text' })).toBeFocused();
  await page.waitForTimeout(400);
  const caption = uniqueCaption('Motion save');
  await page.keyboard.type(caption);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('article', { name: new RegExp(`^${caption},`) })).toBeFocused();
  await page.waitForTimeout(600);
  return caption;
}

/** Two photos added to capture, as the picker would hand them over; F-03 adds one the same way. */
async function addTwoPhotos(page: Page) {
  const photo = await drawJpeg(page);
  await page.getByLabel('Add photos').setInputFiles([
    { name: 'one.jpg', mimeType: 'image/jpeg', buffer: photo },
    { name: 'two.jpg', mimeType: 'image/jpeg', buffer: photo },
  ]);
  const tiles = page.getByRole('list', { name: 'Photos' }).getByRole('button', { name: /of 2/ });
  await expect(tiles).toHaveCount(2);
  return tiles;
}

/**
 * Drags the second photo in capture onto the first with the mouse (dnd-kit's MouseSensor starts after 8 px), and
 * returns each tile's transition as it stood mid-drag, when the other tile is sliding aside: what dnd-kit wrote in
 * its style, and what the browser computed from it.
 */
async function dragSecondPhotoFirst(page: Page) {
  const tiles = await addTwoPhotos(page);
  const sources = () =>
    page
      .getByRole('list', { name: 'Photos' })
      .locator('img')
      .evaluateAll((images) => images.map((image) => (image as HTMLImageElement).src));
  const before = await sources();
  const first = await tiles.nth(0).boundingBox();
  const second = await tiles.nth(1).boundingBox();
  if (!first || !second) throw new Error('The photos in capture have no box');
  await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2);
  await page.mouse.down();
  await page.mouse.move(second.x + second.width / 2 - 16, second.y + second.height / 2, {
    steps: 4,
  });
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2, { steps: 12 });
  await page.waitForTimeout(100);
  const during = await page
    .getByRole('list', { name: 'Photos' })
    .locator(':scope > li:has(img)')
    .evaluateAll((items) =>
      items.map((item) => {
        const style = getComputedStyle(item);
        return {
          written: (item as HTMLElement).style.transition,
          duration: style.transitionDuration,
          easing: style.transitionTimingFunction,
        };
      }),
    );
  await page.mouse.up();
  await page.waitForTimeout(400);
  // The drag really reordered them, so the checks below watched a real reorder.
  expect(await sources()).toEqual([before[1], before[0]]);
  return during.filter((tile) => tile.written.includes('transform'));
}

/** "0.2s", "1e-05s" or "150ms", in ms. */
const milliseconds = (duration: string) =>
  duration.endsWith('ms') ? parseFloat(duration) : parseFloat(duration) * 1000;

/** An entry with two photos, saved through capture as F-03 does; the journal fixture erases it. Returns its id. */
async function entryWithTwoPhotos(page: Page, journal: Journal): Promise<string> {
  await openCapture(page);
  await page.getByRole('textbox', { name: 'Entry text' }).click();
  await page.keyboard.type(uniqueCaption('Motion swipe'));
  await addTwoPhotos(page);
  const ordered = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      /\/api\/v1\/entries\/[^/]+\/media\/order$/.test(response.url()),
  );
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect((await ordered).ok()).toBe(true);
  await expect(page.getByRole('textbox', { name: 'Entry text' })).toBeHidden();
  const [id] = journal.created;
  if (!id) throw new Error('Capture created no entry');
  return id;
}

/**
 * The swipe track's horizontal position on each of the 60 frames from just before `move` (about a second): a jump
 * gives two distinct positions, a glide gives many.
 */
async function trackPositions(page: Page, move: () => Promise<void>): Promise<number[]> {
  await page.evaluate(() => {
    const track = document.querySelector('[aria-roledescription="carousel"] > div');
    if (!track) throw new Error('No swipe on the page');
    const samples: number[] = [];
    window.__track = samples;
    const tick = () => {
      samples.push(new DOMMatrixReadOnly(getComputedStyle(track).transform).m41);
      if (samples.length < 60) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await move();
  await page.waitForTimeout(1200);
  return page.evaluate(() => window.__track ?? []);
}

/** Opens the entry page for a new two-photo entry at the laptop's width, where the swipe has its arrows. */
async function openTwoPhotoEntry(page: Page, journal: Journal) {
  const id = await entryWithTwoPhotos(page, journal);
  await page.goto(`/entries/${id}`);
  const swipe = page.getByRole('group', { name: 'Photos, 2 photos' });
  await expect(swipe.getByRole('img', { name: 'Photo 1 of 2' })).toBeVisible();
  // Embla measures the track once the photos have their place.
  await page.waitForTimeout(500);
  return swipe;
}

const distinct = (positions: number[]) => new Set(positions.map((x) => Math.round(x))).size;

/**
 * Dialogs a screen opens from its own state (task 4.19 review): one per way of keeping a dialog in the page while it
 * fades out (lib/dialog.ts), on screens that need nothing in the journal. You's dialog was drawn only while it was
 * open, and New template and New Era were keyed by `open`: either way gone the frame they closed, so the fade never
 * played.
 */
const PAGE_DIALOGS = [
  { path: '/settings', button: /^Display name/, dialog: 'Display name' },
  { path: '/templates', button: 'New', dialog: 'New template' },
  { path: '/eras', button: 'New Era', dialog: 'New Era' },
];

/** Opens each of PAGE_DIALOGS and closes it with Escape, and returns what moved on each screen. Saves nothing. */
async function openAndClosePageDialogs(page: Page) {
  const seen: { path: string; record: MotionRecord }[] = [];
  for (const { path, button, dialog } of PAGE_DIALOGS) {
    // A new page load starts a new record.
    await page.goto(path);
    await page.getByRole('button', { name: button, exact: typeof button === 'string' }).click();
    await expect(page.getByRole('dialog', { name: dialog })).toBeVisible();
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: dialog })).toBeHidden();
    await page.waitForTimeout(400);
    seen.push({ path, record: await motionSeen(page) });
  }
  return seen;
}

/**
 * Task 4.21: a feed entry's more-actions menu, Edit's capture (the same sheet, or dialog on a laptop, now opened on a
 * saved entry) closed unchanged, and the menu's seal panel closed with Escape. The entry is made through the API for
 * the journal fixture to erase; nothing is saved or sealed.
 */
async function editAndSealFromMenu(page: Page, request: APIRequestContext, journal: Journal) {
  const id = crypto.randomUUID();
  const text = uniqueCaption('Motion edit');
  const made = await request.post('/api/v1/entries', {
    headers: { [DEV_USER_HEADER]: DEV_USER },
    data: {
      id,
      contentJson: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
      },
    },
  });
  expect(made.status()).toBe(201);
  journal.created.push(id);

  await page.goto('/');
  const more = page.getByRole('button', { name: `More actions for ${text}` });
  await more.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const sheet = page.getByRole('dialog', { name: 'Edit entry' });
  await expect(sheet.getByRole('textbox', { name: 'Entry text' })).toBeFocused();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await page.waitForTimeout(400);

  await more.click();
  await page.getByRole('menuitem', { name: 'Seal as Loot Drop' }).click();
  const panel = page.getByRole('dialog', { name: 'Seal as Loot Drop' });
  await expect(panel).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await page.waitForTimeout(400);
}

/**
 * Task 4.23: an entry made through the API is deleted from the feed's ⋯ menu, then restored with the toast's Undo.
 * Returns its id. Its article is watched while it leaves: one sample a frame of its transform, opacity and height.
 */
async function deleteAndUndo(page: Page, request: APIRequestContext, journal: Journal) {
  const id = crypto.randomUUID();
  const text = uniqueCaption('Motion delete');
  const made = await request.post('/api/v1/entries', {
    headers: { [DEV_USER_HEADER]: DEV_USER },
    data: {
      id,
      contentJson: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
      },
    },
  });
  expect(made.status()).toBe(201);
  journal.created.push(id);

  await page.goto('/');
  const entry = page.locator(`article[data-entry-id="${id}"]`);
  await expect(entry).toBeVisible();
  await entry.getByRole('button', { name: `More actions for ${text}` }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const question = page.getByRole('alertdialog', { name: 'Delete this entry?' });
  await expect(question).toBeVisible();
  await page.waitForTimeout(400);
  // Every frame from the tap on: the leaving article's transform, opacity and height while it is in the page.
  await page.evaluate((entryId) => {
    const samples: { transform: string; opacity: number; height: number }[] = [];
    (window as unknown as { __leaving: typeof samples }).__leaving = samples;
    const tick = () => {
      const article = document.querySelector(`article[data-entry-id="${entryId}"]`);
      if (!article) return;
      const style = getComputedStyle(article);
      samples.push({
        transform: new DOMMatrixReadOnly(style.transform).toString(),
        opacity: Number(style.opacity),
        height: article.getBoundingClientRect().height,
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, id);
  await question.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(entry).toHaveCount(0);
  const leaving = await page.evaluate(
    () =>
      (window as unknown as { __leaving: { transform: string; opacity: number; height: number }[] })
        .__leaving,
  );
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(entry).toBeVisible();
  await page.waitForTimeout(400);
  return { id, leaving };
}

/**
 * Task 4.24: Photo dump from the Write menu (the picker opens in the same tap), two photos taken today, prepared in
 * the worker while the plan shows, then File them. The filed entry is this week's, so the feed draws it and it rises
 * in (DESIGN.md §7). Returns the filed entry's id; the journal fixture erases it.
 */
async function fileTodaysDump(page: Page, journal: Journal): Promise<string> {
  const taken = `${todayInMelbourne().replaceAll('-', ':')} 09:00:00`;
  const photos = [await datedJpeg(page, taken), await datedJpeg(page, taken)];
  await page.goto('/');
  await expect(page.locator('main article').first()).toBeVisible();
  await page.getByRole('button', { name: 'Write', exact: true }).filter({ visible: true }).click();
  await page.waitForTimeout(400);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'Photo dump' }).click();
  await (
    await chooser
  ).setFiles(
    photos.map((buffer, i) => ({ name: `today-${i}.jpg`, mimeType: 'image/jpeg', buffer })),
  );
  const sheet = page.getByRole('dialog', { name: 'Photo dump' });
  await expect(sheet.getByText('2 photos', { exact: true })).toBeVisible();
  await page.waitForTimeout(400);
  await sheet.getByRole('button', { name: 'File them' }).click();
  await expect(sheet).toBeHidden({ timeout: 20_000 });
  await expect.poll(() => journal.created.length).toBe(1);
  const [id] = journal.created;
  if (!id) throw new Error('The dump filed nothing');
  await expect(page.locator(`article[data-entry-id="${id}"]`)).toBeVisible();
  await page.waitForTimeout(400);
  return id;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(watchMotion);
});

test.describe('with reduced motion', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  test('the Write menu, capture, the seal panel and the discard question appear and go without moving', async ({
    page,
  }, testInfo) => {
    await openAndCloseEverything(page, testInfo.project.name === 'phone');
    const { animations, transforms } = await motionSeen(page);

    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
    expect(Object.keys(transforms).length).toBeGreaterThanOrEqual(3);
    for (const [name, samples] of Object.entries(transforms)) {
      expect(
        new Set(samples).size,
        `${name} stayed in one place: ${[...new Set(samples)].join(' ; ')}`,
      ).toBe(1);
    }
  });

  // Task 4.21: the same menus, sheet and panel, opened from an entry's ⋯ on a saved entry.
  test('the entry menu, Edit’s capture and the menu’s seal panel appear and go without moving', async ({
    page,
    request,
    journal,
  }) => {
    await editAndSealFromMenu(page, request, journal);
    const { animations, transforms } = await motionSeen(page);
    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
    expect(Object.keys(transforms).length).toBeGreaterThanOrEqual(3);
    for (const [name, samples] of Object.entries(transforms)) {
      expect(new Set(samples).size, `${name} stayed in one place`).toBe(1);
    }
  });

  // Task 4.20 (DESIGN.md §7, "Save from capture"): reduced motion keeps the jump and the focus, and nothing moves.
  test('a save: capture goes, the page jumps and the entry takes focus, without moving', async ({
    page,
  }) => {
    await saveQuickLine(page);
    const { animations, transforms } = await motionSeen(page);
    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
    for (const [name, samples] of Object.entries(transforms)) {
      expect(new Set(samples).size, `${name} stayed in one place`).toBe(1);
    }
  });

  // Task 4.24: the dump's sheet opens with the picker, files, and goes; the filed entry appears; nothing moves.
  test('a photo dump: the sheet comes and goes and the filed entry appears, without moving', async ({
    page,
    journal,
  }) => {
    await fileTodaysDump(page, journal);
    const { animations, transforms } = await motionSeen(page);
    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
    for (const [name, samples] of Object.entries(transforms)) {
      expect(new Set(samples).size, `${name} stayed in one place`).toBe(1);
    }
  });

  // Task 4.23 (DESIGN.md §7, "An entry or row leaves"): under reduced motion a deleted entry is removed at once, with
  // no fade and no gap closing, and Undo's restored entry appears without rising.
  test('a delete and its Undo: the entry goes at once and comes back, without moving', async ({
    page,
    request,
    journal,
  }) => {
    const { id, leaving } = await deleteAndUndo(page, request, journal);
    const { animations } = await motionSeen(page);
    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
    // leave() started nothing from script on the entry, and every frame it was seen it stood still and whole.
    expect(animations.filter((seen) => seen.entryId === id && seen.name === 'script')).toEqual([]);
    expect(new Set(leaving.map((sample) => sample.transform)).size).toBeLessThanOrEqual(1);
    expect(leaving.every((sample) => sample.opacity === 1)).toBe(true);
  });

  test('a toast appears without moving, in Instrument Sans', async ({ page }, testInfo) => {
    const toast = await sealForToast(page, testInfo.project.name === 'phone');
    const { animations, transforms } = await motionSeen(page);
    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
    const toastSamples = Object.entries(transforms).filter(([name]) => name.startsWith('toast'));
    expect(toastSamples).not.toEqual([]);
    for (const [name, samples] of toastSamples) expect(new Set(samples).size, name).toBe(1);
    expect(await toast.evaluate((element) => getComputedStyle(element).fontFamily)).toMatch(
      /^"?Instrument Sans"?,/,
    );
  });

  test('a dialog a screen opens from its own state appears and goes without moving', async ({
    page,
  }) => {
    for (const { path, record } of await openAndClosePageDialogs(page)) {
      expect(
        record.animations.filter(moves).filter((seen) => seen.end > 1),
        path,
      ).toEqual([]);
      const dialogs = Object.entries(record.transforms).filter(([name]) =>
        name.startsWith('dialog'),
      );
      expect(dialogs, path).not.toEqual([]);
      for (const [name, samples] of dialogs)
        expect(new Set(samples).size, `${path} ${name}`).toBe(1);
    }
  });

  // Task 4.19 review: dnd-kit's reorder is retimed to the tokens, so it is a motion of this task's too.
  test('a photo dragged to a new place in capture jumps there: its transition ends within 1 ms', async ({
    page,
  }) => {
    await openCapture(page);
    const sliding = await dragSecondPhotoFirst(page);
    // dnd-kit wrote a transform transition on the tile that made way, and the reduced-motion rule cut it.
    expect(sliding).not.toEqual([]);
    for (const tile of sliding) expect(milliseconds(tile.duration)).toBeLessThanOrEqual(1);
    const { animations } = await motionSeen(page);
    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
  });

  // Task 4.19 review: the swipe's glide is a CSS transition on the track, which the reduced-motion rule cuts, so a
  // press is a jump: the track is only ever seen where it was and where it lands.
  test('on the entry page, the swipe’s arrow and arrow keys jump from photo to photo', async ({
    page,
    journal,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'laptop', 'The arrows are the laptop’s (DESIGN.md §4)');
    const swipe = await openTwoPhotoEntry(page, journal);

    const byArrow = await trackPositions(page, () =>
      page.getByRole('button', { name: 'Next photo' }).click(),
    );
    expect(distinct(byArrow), byArrow.join(' ')).toBeLessThanOrEqual(2);
    const [start = 0] = byArrow;
    expect(byArrow.at(-1)).toBeLessThan(start - 100);

    // The arrow is gone at the end, and focus is on the swipe, where the keys carry on.
    await expect(swipe).toBeFocused();
    const byKey = await trackPositions(page, () => page.keyboard.press('ArrowLeft'));
    expect(distinct(byKey), byKey.join(' ')).toBeLessThanOrEqual(2);
    expect(byKey.at(-1)).toBeCloseTo(start, 0);
  });
});

test.describe('without reduced motion', () => {
  test('every menu, dialog and panel moves, and is done within 300 ms', async ({
    page,
  }, testInfo) => {
    const phone = testInfo.project.name === 'phone';
    await openAndCloseEverything(page, phone);
    const { animations } = await motionSeen(page);
    const names = new Set(animations.map((seen) => seen.name));

    // What DESIGN.md §7 asks for really ran: the menu's arrival, the question's rise, the fades out, and the sheet's
    // slide on a phone (Vaul's own keyframes, retimed) or the dialog's rise on a laptop; on a phone the seal panel too.
    for (const name of ['menu-in', 'rise-in', 'fade-in', 'fade-out']) expect(names).toContain(name);
    // Task 4.20 (MO-02): capture closing slides the sheet down; before, it was taken away in the frame it closed.
    if (phone)
      for (const name of ['slideFromBottom', 'slideToBottom', 'panel-in', 'panel-out'])
        expect(names).toContain(name);

    const long = animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300);
    expect(long).toEqual([]);
  });

  test('the entry menu, Edit’s capture and the menu’s seal panel move on the tokens, within 300 ms', async ({
    page,
    request,
    journal,
  }, testInfo) => {
    await editAndSealFromMenu(page, request, journal);
    const { animations } = await motionSeen(page);
    const names = new Set(animations.map((seen) => seen.name));
    for (const name of ['menu-in', 'fade-in', 'fade-out']) expect(names).toContain(name);
    // The seal panel slides on a phone and rises on a laptop (design.md §10), as from capture (task 4.19).
    const phone = testInfo.project.name === 'phone';
    for (const name of phone ? ['panel-in', 'panel-out'] : ['rise-in'])
      expect(names).toContain(name);
    expect(animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300)).toEqual([]);
  });

  // Task 4.20 (DESIGN.md §7, "Save from capture"): the sheet slides down (the dialog fades out on a laptop), and only
  // then does the saved entry rise in, once, so the rise is seen rather than played under the sheet.
  test('a save: capture leaves, then the entry rises in once, all within 300 ms', async ({
    page,
  }, testInfo) => {
    const phone = testInfo.project.name === 'phone';
    await saveQuickLine(page);
    const { animations } = await motionSeen(page);
    const leaving = animations.filter((seen) =>
      phone ? seen.name === 'slideToBottom' : seen.name === 'fade-out',
    );
    const rising = animations.filter((seen) => seen.name === 'rise-in' && seen.entryId !== null);
    expect(leaving).not.toEqual([]);
    expect(rising).toHaveLength(1);
    const exitEnds = Math.max(...leaving.map((seen) => seen.startedAt + seen.end));
    // A frame's grace: both times are read once a frame.
    expect(rising[0]?.startedAt).toBeGreaterThanOrEqual(exitEnds - 20);
    expect(animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300)).toEqual([]);
  });

  // Task 4.24 (REVIEW.md #22): the dump's filed entry rises in once on the feed, and every motion of the dump is
  // over within 300 ms.
  test('a photo dump: the filed entry rises in once, and all is done within 300 ms', async ({
    page,
    journal,
  }) => {
    const id = await fileTodaysDump(page, journal);
    const { animations } = await motionSeen(page);
    expect(
      animations.filter((seen) => seen.name === 'rise-in' && seen.entryId === id),
    ).toHaveLength(1);
    expect(animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300)).toEqual([]);
  });

  // Task 4.23: the entry fades (quick), then its gap closes (base), on the tokens; Undo brings it back rising in.
  test('a delete and its Undo: the entry fades, its gap closes, and it rises back, each within 300 ms', async ({
    page,
    request,
    journal,
  }) => {
    const { id, leaving } = await deleteAndUndo(page, request, journal);
    const { animations } = await motionSeen(page);
    const scripted = animations.filter((seen) => seen.entryId === id && seen.name === 'script');
    expect(scripted.map((seen) => seen.properties.sort().join(' '))).toEqual(
      expect.arrayContaining(['opacity', expect.stringContaining('height')]),
    );
    for (const seen of scripted) expect(seen.end).toBeLessThanOrEqual(300);
    // It faded before it shrank, and it never moved sideways or up and down.
    expect(leaving.some((sample) => sample.opacity < 1)).toBe(true);
    expect(new Set(leaving.map((sample) => sample.transform)).size).toBe(1);
    const rising = animations.filter((seen) => seen.name === 'rise-in' && seen.entryId === id);
    expect(rising).toHaveLength(1);
    expect(animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300)).toEqual([]);
  });

  test('a toast rises in Instrument Sans, and is done within 300 ms', async ({
    page,
  }, testInfo) => {
    const toast = await sealForToast(page, testInfo.project.name === 'phone');
    expect(await toast.evaluate((element) => getComputedStyle(element).fontFamily)).toMatch(
      /^"?Instrument Sans"?,/,
    );
    // The font is really in use, not only named: its file has loaded.
    expect(await page.evaluate(() => document.fonts.check('16px "Instrument Sans"'))).toBe(true);

    const { animations, transforms } = await motionSeen(page);
    const toastMoves = animations.filter(
      (seen) => seen.name === 'transition: transform' || seen.name === 'transition: opacity',
    );
    expect(toastMoves).not.toEqual([]);
    expect(animations.filter((seen) => !seen.star && seen.end > 300)).toEqual([]);
    // This toast comes with a seal, so the sealing moment plays too (task 4.28, e2e/moments.spec.ts), within its 600 ms.
    const sealing = animations.filter((seen) => seen.star && seen.name !== 'twinkle');
    expect(sealing).not.toEqual([]);
    expect(sealing.filter((seen) => seen.end > 600)).toEqual([]);
    // It rose: the first visible frame sat lower than where it rests.
    const toastSamples =
      Object.entries(transforms).find(([name]) => name.startsWith('toast'))?.[1] ?? [];
    expect(new Set(toastSamples).size).toBeGreaterThan(1);
  });

  // Task 4.19 review: closing is a fade too (DESIGN.md §7), so these dialogs must stay in the page until it ends. A
  // dialog taken away the frame it closed plays no fade-out at all.
  test('a dialog a screen opens from its own state rises in and fades out, within 300 ms', async ({
    page,
  }) => {
    for (const { path, record } of await openAndClosePageDialogs(page)) {
      const names = record.animations.map((seen) => seen.name);
      expect(names, path).toContain('rise-in');
      expect(names, path).toContain('fade-out');
      expect(
        record.animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300),
        path,
      ).toEqual([]);
    }
  });

  test('a photo dragged to a new place in capture slides there on the tokens', async ({ page }) => {
    await openCapture(page);
    const sliding = await dragSecondPhotoFirst(page);
    expect(sliding).not.toEqual([]);
    for (const tile of sliding) {
      // MOTION.base with the ease-in-out curve, written through dnd-kit (MediaTray.tsx).
      expect(tile.written).toContain('200ms');
      expect(tile.written).toContain('var(--ease-in-out)');
      expect(milliseconds(tile.duration)).toBe(200);
      expect(tile.easing).toBe('cubic-bezier(0.65, 0, 0.35, 1)');
    }
    const { animations } = await motionSeen(page);
    expect(animations.map((seen) => seen.name)).toContain('transition: transform');
    expect(animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300)).toEqual([]);
  });

  test('on the entry page, the swipe’s arrow and arrow keys glide, without overshooting', async ({
    page,
    journal,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'laptop', 'The arrows are the laptop’s (DESIGN.md §4)');
    const swipe = await openTwoPhotoEntry(page, journal);

    // A glide passes through places between the two photos; before the build journal's §8 item 6 was fixed, the
    // arrow's first press jumped (two places only).
    const byArrow = await trackPositions(page, () =>
      page.getByRole('button', { name: 'Next photo' }).click(),
    );
    expect(distinct(byArrow), byArrow.join(' ')).toBeGreaterThan(2);
    const end = byArrow.at(-1) ?? 0;
    expect(Math.min(...byArrow)).toBeGreaterThanOrEqual(end - 0.5);

    await expect(swipe).toBeFocused();
    const byKey = await trackPositions(page, () => page.keyboard.press('ArrowLeft'));
    expect(distinct(byKey), byKey.join(' ')).toBeGreaterThan(2);
    const back = byKey.at(-1) ?? 0;
    expect(Math.max(...byKey)).toBeLessThanOrEqual(back + 0.5);

    // The glide is the track's CSS transition, and like everything else it ends within 300 ms (REVIEW #37: about
    // 810 ms before task 4.19).
    const { animations } = await motionSeen(page);
    expect(animations.map((seen) => seen.name)).toContain('transition: transform');
    expect(animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300)).toEqual([]);
  });
});

/**
 * Task 4.22 (DESIGN.md §7 "On this day opens or closes", MO-13): two memories made through the API for today, the
 * strip opened and closed. Returns the list's own box heights, one per frame, while it opens.
 */
async function openAndCloseOnThisDay(page: Page, request: APIRequestContext, journal: Journal) {
  await makeMemories(request, journal);
  await page.goto('/');
  const row = page.getByRole('region', { name: 'On this day' }).getByRole('button', {
    name: /On this day/,
  });
  await expect(row).toBeVisible();
  const list = page.locator(`[id="${await row.getAttribute('aria-controls')}"]`);
  // Every frame from the press: the list's height and the first row's place on screen.
  await page.evaluate(
    (id) => {
      const samples: { height: number; top: number }[] = [];
      (window as unknown as { __otd: typeof samples }).__otd = samples;
      const tick = () => {
        const element = document.getElementById(id);
        const link = element?.querySelector('a');
        if (element && link)
          samples.push({
            height: element.getBoundingClientRect().height,
            top: link.getBoundingClientRect().top - element.getBoundingClientRect().top,
          });
        if (samples.length < 40) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    (await row.getAttribute('aria-controls')) ?? '',
  );
  await row.click();
  await expect(list).toHaveAttribute('data-open', 'true');
  await page.waitForTimeout(500);
  const frames = await page.evaluate(
    () => (window as unknown as { __otd: { height: number; top: number }[] }).__otd,
  );
  await row.click();
  await expect(list).not.toHaveAttribute('data-open');
  await page.waitForTimeout(400);
  return frames;
}

test.describe('On this day (task 4.22)', () => {
  test('with reduced motion it opens at once, and nothing in it moves', async ({
    page,
    request,
    journal,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const frames = await openAndCloseOnThisDay(page, request, journal);
    const { animations } = await motionSeen(page);
    // Nothing moves (the chevron's turn included), and the list's growth ends within the 0.01 ms the reduced-motion
    // rule leaves.
    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
    expect(animations.filter((seen) => seen.end > 1)).toEqual([]);
    // The rows never slide: each frame has the first row at the list's top (its 8 px of padding).
    expect(new Set(frames.map((frame) => Math.round(frame.top))).size).toBe(1);
    // Full height from the first frame after the press: at most one frame at 0, then one height.
    const opened = frames
      .filter((frame) => frame.height > 0)
      .map((frame) => Math.round(frame.height));
    expect(new Set(opened).size).toBe(1);
  });

  test('without it, the list grows with grid rows as it fades, on the tokens, within 300 ms', async ({
    page,
    request,
    journal,
  }) => {
    const frames = await openAndCloseOnThisDay(page, request, journal);
    const { animations } = await motionSeen(page);
    const names = animations.map((seen) => seen.name);
    expect(names).toContain('transition: grid-template-rows');
    expect(names).toContain('transition: opacity');
    // The rows never slide (no transform): the list grows and they fade.
    expect(new Set(frames.map((frame) => Math.round(frame.top))).size).toBe(1);
    // It grows over several frames, not in one.
    const heights = new Set(frames.map((frame) => Math.round(frame.height)));
    expect(heights.size).toBeGreaterThan(2);
    expect(animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300)).toEqual([]);
  });
});

/** The shell's bar: the phone's top bar, or the laptop's back-link row (task 4.27). */
const shellBar = (page: Page) => page.getByRole('banner').first();

/**
 * Task 4.27 (MO-10, DESIGN.md §7 "Forward" and "Back"): the feed, then a week from its line, then "← Journal", which
 * goes back in history. Waits after each step, so each entrance is over. Creates nothing.
 */
async function feedToWeekAndBack(page: Page) {
  await page.goto('/');
  const week = page.locator('main a[href^="/weeks/"]').first();
  await expect(week).toBeVisible();
  await week.click();
  await expect(page).toHaveURL(/\/weeks\/[0-9a-f-]{36}$/);
  await expect(page.locator('main a[href^="/entries/"]').first()).toBeVisible();
  await page.waitForTimeout(400);
  await shellBar(page).getByRole('link', { name: 'Journal' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(week).toBeVisible();
  await page.waitForTimeout(400);
}

test.describe('moving between screens (task 4.27)', () => {
  test('forward the new screen rises, Back only fades, the bars stay still, all within 300 ms', async ({
    page,
  }) => {
    await feedToWeekAndBack(page);
    const { animations, screen } = await motionSeen(page);
    // The first screen of the visit played nothing; then one entrance per screen change.
    const entrances = animations.filter((seen) => seen.screen);
    expect(entrances.map((seen) => seen.name)).toEqual(['rise-in', 'fade-in']);
    expect(entrances[0]?.properties.sort()).toEqual(['opacity', 'transform']);
    expect(entrances[1]?.properties).toEqual(['opacity']);
    expect(entrances.map((seen) => seen.end)).toEqual([200, 150]);
    // The screen was seen moving, then at rest with nothing left transformed (fill-mode backwards).
    expect(new Set(screen).size).toBeGreaterThan(1);
    expect(screen.at(-1)).toBe('matrix(1, 0, 0, 1, 0, 0) none');
    // The top bar, the tab bar and the side nav never move.
    expect(animations.filter((seen) => seen.shell).filter(moves)).toEqual([]);
    expect(animations.filter((seen) => seen.name !== 'twinkle' && seen.end > 300)).toEqual([]);
  });

  test('with reduced motion a screen change starts no animation, and the screen never moves', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await feedToWeekAndBack(page);
    const { animations, screen } = await motionSeen(page);
    expect(animations.filter((seen) => seen.screen)).toEqual([]);
    expect(animations.filter(moves).filter((seen) => seen.end > 1)).toEqual([]);
    expect(new Set(screen).size, [...new Set(screen)].join(' ; ')).toBe(1);
  });

  test('a tap straight after a screen change acts at once, while the new screen is still rising', async ({
    page,
  }) => {
    // Once there and back, so the week's code and data are loaded and the next visit draws it in the first frame.
    await feedToWeekAndBack(page);
    // The next screen's entrance is held at its middle frame (100 of its 200 ms), so the tap surely lands during it
    // however busy the machine is: racing a 200 ms clock from outside the page failed on a loaded laptop. The tap is
    // a real one, by position, and the page writes down the screen's state at the moment it arrives.
    await page.evaluate(() => {
      const main = document.getElementById('main');
      if (!main) throw new Error('No <main>');
      const hold = new MutationObserver(() => {
        const entrance = main.firstElementChild?.getAnimations() ?? [];
        if (entrance.length === 0) return;
        for (const animation of entrance) {
          animation.pause();
          animation.currentTime = 100;
        }
        hold.disconnect();
      });
      hold.observe(main, { childList: true });
      document.addEventListener(
        'click',
        () => {
          const screen = main.firstElementChild;
          if (!(screen instanceof HTMLElement)) return;
          const style = getComputedStyle(screen);
          (window as unknown as { __tap: object }).__tap = {
            entrance: screen
              .getAnimations()
              .map((animation) => (animation as CSSAnimation).animationName),
            opacity: Number(style.opacity),
            risen: new DOMMatrixReadOnly(style.transform).m42,
            pointerEvents: style.pointerEvents,
            inert: screen.closest('[inert]') !== null,
          };
        },
        { capture: true },
      );
    });

    await page.locator('main a[href^="/weeks/"]').first().click();
    await expect(page).toHaveURL(/\/weeks\/[0-9a-f-]{36}$/);
    // A row of the week's own screen, the one rising: until the router commits the week, the feed's entry links
    // match `main a[href^="/entries/"]` too, and one of those would leave the page under the tap.
    const row = page.locator('main > .screen-rise a[href^="/entries/"]').first();
    await expect(row).toBeVisible();
    // By position, as a finger lands: Playwright's own click would wait for the row to stop moving.
    const box = await row.boundingBox();
    if (!box) throw new Error('The week has no entry row');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

    // The tap arrived mid-rise: half faded in and still below its place, with nothing turning input off.
    const tap = (await page.evaluate(() => (window as unknown as { __tap?: object }).__tap)) as {
      entrance: string[];
      opacity: number;
      risen: number;
      pointerEvents: string;
      inert: boolean;
    };
    expect(tap.entrance).toEqual(['rise-in']);
    expect(tap.opacity).toBeGreaterThan(0);
    expect(tap.opacity).toBeLessThan(1);
    expect(tap.risen).toBeGreaterThan(0);
    expect(tap).toMatchObject({ pointerEvents: 'auto', inert: false });
    // And it acted at once: the entry opens without waiting for the held entrance to end.
    await expect(page).toHaveURL(/\/entries\/[0-9a-f-]{36}$/);
  });

  test('the screen changes shift no layout: forward, Back and on to an entry stay at 0.1 or less', async ({
    page,
  }) => {
    // Layout shift is counted for the whole visit (one document), as Chrome's CLS is: the entrances move the screen
    // by transform, which isn't a shift, and the bars never move. Like CLS, it leaves out shifts within 500 ms of an
    // input (hadRecentInput), and every step here starts with a click, so this is the CLS figure, not a proof that
    // nothing at all moved in those windows (the 4.27 review).
    await page.addInitScript(() => {
      const seen = { total: 0 };
      (window as unknown as { __shift: typeof seen }).__shift = seen;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        })[]) {
          if (!entry.hadRecentInput) seen.total += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await feedToWeekAndBack(page);
    await page.locator('main a[href^="/weeks/"]').first().click();
    await page.locator('main > .screen-rise a[href^="/entries/"]').first().click();
    await expect(page).toHaveURL(/\/entries\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(400);
    const shift = await page.evaluate(
      () => (window as unknown as { __shift: { total: number } }).__shift.total,
    );
    console.log(`layout shift over feed → week → Journal → week → entry: ${shift.toFixed(4)}`);
    expect(shift).toBeLessThanOrEqual(0.1);
  });
});

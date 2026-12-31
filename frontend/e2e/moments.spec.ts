import type { APIRequestContext, Page, TestInfo } from '@playwright/test';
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

// The two signature moments and the feed's quiet opening (task 4.28, D-44, DESIGN.md §7), in a real browser: a Loot Drop
// opening (700 ms), sealing (600 ms), and a Loot Drop that opens while the feed shows it. Sealing is real. An opening
// can't be: the server opens nothing before 9:00 the next day at the earliest (D-10), so its answers are put in place
// with page.route, around a real entry the journal fixture erases.
//
// A moment is timed from the page's own frames, not from the test's clock: every frame the script below writes down
// what each moving part looks like. The check is on what is seen, so it holds for CSS, element.animate and Motion.

interface Frame {
  at: number;
  /** Each watched part's opacity and place, or null while it isn't there. */
  parts: Record<string, string | null>;
}

interface Watched {
  frames: Frame[];
  /** When each part's animations end, in ms after they start: their own clock, which a late frame can't stretch. */
  ends: Record<string, number>;
  /** Layout shift, with and without the shifts Chrome forgives for half a second after a tap. */
  shift: number;
  shiftOutsideInput: number;
}

const PARTS = {
  words: '[data-opening-words]',
  light: 'svg[role="img"] path.stroke-accent',
};

declare global {
  interface Window {
    __moment?: Watched;
  }
}

/** Runs in the page before its own scripts. `parts` are selectors by name; each is looked up again every frame. */
function watchParts(parts: Record<string, string>) {
  const record: Watched = { frames: [], ends: {}, shift: 0, shiftOutsideInput: 0 };
  window.__moment = record;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as (PerformanceEntry & {
      value: number;
      hadRecentInput: boolean;
    })[]) {
      record.shift += entry.value;
      if (!entry.hadRecentInput) record.shiftOutsideInput += entry.value;
    }
  }).observe({ type: 'layout-shift', buffered: true });
  const look = (selector: string) => {
    const element = document.querySelector(selector);
    if (!element) return null;
    const style = getComputedStyle(element);
    const m = new DOMMatrixReadOnly(style.transform);
    // A path's end is where the light is; anything else is its opacity and how far it is from its place.
    const path = element.getAttribute('d');
    return path === null
      ? `${Number(style.opacity).toFixed(3)} at ${m.m41.toFixed(1)},${m.m42.toFixed(1)}${style.clipPath === 'none' ? '' : ` ${style.clipPath}`}`
      : `${path.split(' ').slice(-2).join(',')}${style.clipPath === 'none' ? '' : ` ${style.clipPath}`}`;
  };
  const tick = (at: number) => {
    for (const [name, selector] of Object.entries(parts))
      for (const { effect } of document.querySelector(selector)?.getAnimations() ?? [])
        record.ends[name] = Math.max(
          record.ends[name] ?? 0,
          Number(effect?.getComputedTiming().endTime),
        );
    record.frames.push({
      at,
      parts: Object.fromEntries(
        Object.entries(parts).map(([name, selector]) => [name, look(selector)]),
      ),
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const watched = async (page: Page): Promise<Watched> => {
  const record = await page.evaluate(() => window.__moment);
  if (!record) throw new Error('The watcher never ran');
  return record;
};

/** The frames in which a part was there, as it changed: the first look, then each new one, with its time. */
function changes({ frames }: Watched, part: string) {
  const seen: { at: number; look: string }[] = [];
  for (const { at, parts } of frames) {
    const look = parts[part];
    if (look && seen.at(-1)?.look !== look) seen.push({ at, look });
  }
  return seen;
}

/** Two frames at 60 a second: the first change is drawn a frame after the start, and the last a frame after the end. */
const FRAMES = 34;

const headers = { [DEV_USER_HEADER]: DEV_USER };

interface Whole {
  id: string;
  title: string | null;
  contentText: string | null;
  [key: string]: unknown;
}

/** A real entry, made through the API and erased by the journal fixture, `days` back from today. */
async function makeEntry(
  request: APIRequestContext,
  journal: Journal,
  title: string,
  days = 0,
): Promise<Whole> {
  const day = new Date(Date.now() - days * 86_400_000);
  const made = await request.post('/api/v1/entries', {
    headers,
    data: {
      id: crypto.randomUUID(),
      title,
      entryDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(day),
      contentJson: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'You made it. Say hello.' }] },
        ],
      },
    },
  });
  expect(made.status()).toBe(201);
  const entry = (await made.json()) as Whole;
  journal.created.push(entry.id);
  return entry;
}

/** The entry as the server sends it while it is sealed: its dates and nothing else (EntryMapper, D-10). */
const redacted = (entry: Whole) => ({
  ...entry,
  title: null,
  contentJson: null,
  contentText: null,
  media: [],
  tags: [],
  isLocked: true,
});

const openedRow = (entry: Whole) => ({
  ...entry,
  contentJson: undefined,
  previewLine: entry.contentText,
  firstMediaKind: null,
  photoCount: 0,
  voiceNoteCount: 0,
  thumbnailUrl: null,
  deletedAt: null,
});

/**
 * Makes the server say this entry is a Loot Drop that has opened, sealed until `opensAt`: its page, the feed and the
 * Opened list. Seeing it takes it off the list, as on the server. Nothing real is sealed or marked.
 */
async function pretendLootDrop(page: Page, entry: Whole, opensAt: Date) {
  const state = { seen: false };
  const drop = { ...entry, unlockDate: opensAt.toISOString() };
  const open = () => Date.now() >= opensAt.getTime();
  const now = () => (open() ? drop : redacted(drop));
  await page.route(`**/api/v1/entries/${entry.id}`, (route) => route.fulfill({ json: now() }));
  await page.route('**/api/v1/entries/opened', (route) =>
    route.fulfill({ json: open() && !state.seen ? [openedRow(drop)] : [] }),
  );
  await page.route(`**/api/v1/entries/${entry.id}/mark-seen`, (route) => {
    state.seen = true;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/v1/feed?**', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { items: { entries: Whole[] }[] };
    for (const week of body.items)
      week.entries = week.entries.map((each) => (each.id === entry.id ? now() : each));
    await route.fulfill({ response, json: body });
  });
  return state;
}

const yesterday = () => new Date(Date.now() - 86_400_000);

/** From the Journal's Opened row to the Loot Drop's page, as a reader comes to it the first time. */
async function openFromTheFeed(page: Page, title: string) {
  await page.goto('/');
  await page.getByRole('link', { name: `A Loot Drop opened ${title}` }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeAttached();
}

const over = (page: Page) =>
  expect(page.locator(PARTS.words)).toHaveCSS('opacity', '1', { timeout: 5000 });

test.describe('a Loot Drop opening', () => {
  test('the light travels to You and the words come up, within 700 ms, once, shifting nothing', async ({
    page,
    request,
    journal,
  }) => {
    const title = uniqueCaption('Opening');
    await pretendLootDrop(page, await makeEntry(request, journal, title, 40), yesterday());
    await page.addInitScript(watchParts, PARTS);
    await openFromTheFeed(page, title);
    await over(page);

    const record = await watched(page);
    const light = changes(record, 'light').filter((change) => change.look.includes(','));
    const words = changes(record, 'words');
    // The light's first step is a frame into the moment, so the frame before it is the start.
    const start = light[0]?.at ?? 0;
    const lasted = (words.at(-1)?.at ?? 0) - start;
    // Also from the first frame that draws the page: the light waits for the first free frame after that busy draw.
    const drawn = (words.at(-1)?.at ?? 0) - (words[0]?.at ?? 0);
    console.log(
      `opening: the light ${Math.round((light.at(-1)?.at ?? 0) - start)} ms, in all ${Math.round(lasted)} ms, ${Math.round(drawn)} ms from the first draw, layout shift ${record.shift.toFixed(4)}`,
    );
    expect(lasted).toBeLessThanOrEqual(700 + FRAMES);
    // The busy first draw comes on top: 733 to 783 ms on a production build, up to 867 on the development server
    // (journal 4.28). A bound, so it can't grow unnoticed.
    expect(drawn).toBeLessThanOrEqual(1000);
    expect(light.at(-1)?.look).toBe('212,74');
    // It never turns back, and arrives before the words are half there.
    const xs = light.map((change) => Number(change.look.split(',')[0]));
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    const half = words.find((change) => Number.parseFloat(change.look) > 0.5);
    expect(half?.at).toBeGreaterThan(light.at(-1)?.at ?? Infinity);
    expect(words.at(-1)?.look).toBe('1.000 at 0.0,0.0');
    expect(record.shift).toBeLessThanOrEqual(0.1);
    await expectAccessible(page, 'an opened Loot Drop');

    // Seen now, so coming back shows it as it is.
    await page.getByRole('link', { name: 'Journal' }).first().click();
    await page.goto(page.url().replace(/\/$/, `/entries/${journal.created[0]}`));
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.locator(PARTS.words)).toHaveCount(0);
  });

  test('a tap during it acts at once, and finishes it', async ({ page, request, journal }) => {
    const title = uniqueCaption('Opening tap');
    await pretendLootDrop(page, await makeEntry(request, journal, title, 40), yesterday());
    // The page itself taps, on the first frame that draws the moment: a tap from the test could arrive too late.
    await page.addInitScript(() => {
      const wait = () => {
        const words = document.querySelector('[data-opening-words]');
        const reply = [...(words?.querySelectorAll('button') ?? [])].find((button) =>
          button.textContent?.includes('Reply to past you'),
        );
        if (!words || !reply) return void requestAnimationFrame(wait);
        const before = Number(getComputedStyle(words).opacity);
        const box = reply.getBoundingClientRect();
        // What a finger there lands on: nothing lies over the page, and nothing is inert.
        const under = document.elementFromPoint(
          box.left + box.width / 2,
          Math.min(box.top + box.height / 2, innerHeight - 1),
        );
        under?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        (under as HTMLElement | null)?.click();
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            (window as unknown as { __tap: object }).__tap = {
              before,
              on: reply.contains(under),
              after: Number(getComputedStyle(words).opacity),
            };
          }),
        );
      };
      requestAnimationFrame(wait);
    });
    await openFromTheFeed(page, title);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __tap?: object }).__tap))
      .toMatchObject({ before: 0, on: true, after: 1 });
    // The tap did what the button does: capture is opening on a reply.
    await expect(page.getByRole('dialog', { name: 'Reply to past you' })).toBeVisible();
  });

  test('with reduced motion nothing moves: the star is drawn, and the words fade in within 150 ms', async ({
    page,
    request,
    journal,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const title = uniqueCaption('Opening still');
    await pretendLootDrop(page, await makeEntry(request, journal, title, 40), yesterday());
    await page.addInitScript(watchParts, PARTS);
    await openFromTheFeed(page, title);
    await over(page);
    const record = await watched(page);
    expect(changes(record, 'light').map((change) => change.look)).toEqual(['212,74']);
    const words = changes(record, 'words');
    expect(words.every((change) => change.look.endsWith(' at 0.0,0.0'))).toBe(true);
    // From the first change, not the first look: the page's own first draw can hold the clock back.
    const fade = (words.at(-1)?.at ?? 0) - (words[1]?.at ?? 0);
    expect(fade).toBeLessThanOrEqual(150 + FRAMES);
  });

  test('in the feed: the sealed card fades out where the entry fades in, and the Opened row rises', async ({
    page,
    request,
    journal,
  }) => {
    const title = uniqueCaption('Opens here');
    const entry = await makeEntry(request, journal, title);
    const opensAt = new Date(Date.now() + 6000);
    await pretendLootDrop(page, entry, opensAt);
    const article = `[data-entry-id="${entry.id}"]`;
    await page.addInitScript(watchParts, {
      card: `${article} div:has(> a[aria-label^="Sealed Loot Drop"])`,
      entry: `${article} .entry-opens`,
      row: '[aria-label="Opened Loot Drops"]',
    });
    await page.goto('/');
    await expect(page.locator(article)).toHaveAttribute('aria-label', 'Sealed Loot Drop');
    // Nothing of it until the server opens it (D-10).
    await expect(page.getByText(title)).toHaveCount(0);

    await expect(page.locator(article)).toHaveAttribute('aria-label', new RegExp(`^${title}`), {
      timeout: 15_000,
    });
    await expect(page.getByText('A Loot Drop opened')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.locator(`${article} a[aria-label^="Sealed Loot Drop"]`)).toHaveCount(0);
    await expect(page.locator(`${article} .entry-opens`)).toHaveCount(0);

    const record = await watched(page);
    const card = changes(record, 'card');
    const arriving = changes(record, 'entry');
    const row = changes(record, 'row');
    const lasted = (arriving.at(-1)?.at ?? 0) - (arriving[0]?.at ?? 0);
    console.log(
      `in the feed: the entry fades in over ${Math.round(lasted)} ms, layout shift ${record.shiftOutsideInput.toFixed(4)}`,
    );
    // By the animations' own lengths: one late frame made the frames say 300 ms for the entry's 250 (journal 4.28).
    expect(record.ends.entry).toBe(250);
    expect(record.ends.card).toBe(150);
    expect(record.ends.row).toBe(200);
    // The card went from whole to nothing and never moved; the entry came from nothing and never moved.
    expect(card[0]?.look).toBe('1.000 at 0.0,0.0');
    expect(Number.parseFloat(card.at(-1)?.look ?? '1')).toBeLessThan(0.5);
    expect(Number.parseFloat(arriving[0]?.look ?? '1')).toBeLessThan(0.5);
    for (const change of [...card, ...arriving]) expect(change.look).toMatch(/ at 0\.0,0\.0$/);
    // The row rises from 8 px or less below its place.
    expect(Number.parseFloat(row[0]?.look.split(',')[1] ?? '0')).toBeGreaterThan(0);
    expect(row.at(-1)?.look).toBe('1.000 at 0.0,0.0');
    expect(record.shiftOutsideInput).toBeLessThanOrEqual(0.1);
  });

  /** Puts a tall photo, 4:5 as a phone's portrait is cropped, on an entry before it is pretended a Loot Drop. */
  async function addTallPhoto(page: Page, request: APIRequestContext, entry: Whole) {
    const uploaded = await request.post(`/api/v1/entries/${entry.id}/media`, {
      headers,
      multipart: {
        file: {
          name: 'tall.jpg',
          mimeType: 'image/jpeg',
          buffer: await drawJpeg(page, { width: 1000, height: 1250 }),
        },
      },
    });
    expect(uploaded.status()).toBe(201);
    entry.media = [await uploaded.json()];
  }

  /** Each painted frame: how tall the shown part of the opening entry's end is, and where the next entry starts. */
  const watchBelow = (id: string) => {
    const seen: { next: number; end: number }[] = [];
    (window as unknown as { __below: object }).__below = seen;
    const article = document.querySelector(`[data-entry-id="${id}"]`);
    const all = [...document.querySelectorAll('article[data-entry-id]')];
    const next = article && all[all.indexOf(article) + 1];
    if (!article || !next) throw new Error('No entry after the Loot Drop');
    const painted = new MessageChannel();
    painted.port1.onmessage = () => {
      const entry = article.querySelector('.entry-opens');
      const clipped = entry
        ? /inset\(\S+ \S+ ([\d.]+)px/.exec(getComputedStyle(entry).clipPath)
        : null;
      seen.push({
        next: Math.round(next.getBoundingClientRect().top),
        end: Math.round(article.getBoundingClientRect().bottom - Number(clipped?.[1] ?? 0)),
      });
    };
    const tick = () => {
      painted.port2.postMessage(null);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  // Task 4.28's second review: an entry with a photo is several times as tall as its card, and what follows it dropped
  // there in one frame (layout shift 0.27 on a phone). It slides, and the entry is uncovered in step (slideBelow.ts).
  test('in the feed, with a tall photo: what follows slides down as the entry is uncovered, shifting nothing', async ({
    page,
    request,
    journal,
  }) => {
    // Something to slide, in a journal without sample content too: two entries a week back.
    await makeEntry(request, journal, uniqueCaption('Below one'), 8);
    await makeEntry(request, journal, uniqueCaption('Below two'), 8);
    const title = uniqueCaption('Opens a photo');
    const entry = await makeEntry(request, journal, title);
    await addTallPhoto(page, request, entry);
    await pretendLootDrop(page, entry, new Date(Date.now() + 7000));
    await page.addInitScript(watchParts, {});
    await page.goto('/');
    const article = page.locator(`[data-entry-id="${entry.id}"]`);
    await expect(article).toHaveAttribute('aria-label', 'Sealed Loot Drop');
    await page.evaluate(watchBelow, entry.id);
    await expect(article).toHaveAttribute('aria-label', new RegExp(`^${title}`), {
      timeout: 15_000,
    });
    await expect(page.getByText('A Loot Drop opened')).toBeVisible();
    await page.waitForTimeout(500);

    const { shiftOutsideInput } = await watched(page);
    const below = await page.evaluate(
      () => (window as unknown as { __below: { next: number; end: number }[] }).__below,
    );
    console.log(
      `in the feed, a tall photo: layout shift ${shiftOutsideInput.toFixed(4)}, what follows went from ${below[0]?.next} to ${below.at(-1)?.next} px`,
    );
    expect(shiftOutsideInput).toBeLessThanOrEqual(0.1);
    const tops = below.map((frame) => frame.next);
    expect(tops.at(-1)! - tops[0]!).toBeGreaterThan(200);
    // It went there through places in between, never back, and was never drawn over the entry above it.
    expect(new Set(tops).size).toBeGreaterThan(4);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    for (const { next, end } of below) expect(next).toBeGreaterThanOrEqual(end - 1);
  });

  test('in the feed, with reduced motion: the entry and what follows are in place at once, and nothing slides', async ({
    page,
    request,
    journal,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await makeEntry(request, journal, uniqueCaption('Below still'), 8);
    const title = uniqueCaption('Opens still');
    const entry = await makeEntry(request, journal, title);
    await addTallPhoto(page, request, entry);
    await pretendLootDrop(page, entry, new Date(Date.now() + 7000));
    await page.goto('/');
    const article = page.locator(`[data-entry-id="${entry.id}"]`);
    await expect(article).toHaveAttribute('aria-label', 'Sealed Loot Drop');
    await page.evaluate(watchBelow, entry.id);
    await expect(article).toHaveAttribute('aria-label', new RegExp(`^${title}`), {
      timeout: 15_000,
    });
    await expect(page.getByText('A Loot Drop opened')).toBeVisible();
    await page.waitForTimeout(500);
    const tops = await page.evaluate(() =>
      (window as unknown as { __below: { next: number }[] }).__below.map((frame) => frame.next),
    );
    // Where it was and where it is, and at most one place between them: the entry and the Opened row are two answers.
    expect(new Set(tops).size).toBeLessThanOrEqual(3);
    expect(tops.at(-1)! - tops[0]!).toBeGreaterThan(200);
  });

  // Task 4.28's review: the row arrives above the reader, so what they are reading must not move. The browser's scroll
  // anchoring does it, as long as nothing the moment does switches it off: a transform on the feed, or a card that
  // turns `absolute`.
  // Just past it is the hard case: the Opened row's 96 px and the entry can land in one frame, and measured then, a card
  // just above the screen seems to be on it (slideBelow.ts).
  for (const [where, past] of [
    ['just past it', 40],
    ['read further down', 800],
  ] as const)
    test(`in the feed, ${where}: what is on screen stays where it is`, async ({
      page,
      request,
      journal,
    }) => {
      // Enough under it to scroll past the first screen, in a journal without sample content too: a week back, because a
      // week lists its entries in day order.
      for (let i = 0; i < 9; i++) await makeEntry(request, journal, uniqueCaption('Read'), 8);
      const title = uniqueCaption('Opens above');
      const entry = await makeEntry(request, journal, title);
      const opensAt = new Date(Date.now() + 8000);
      await pretendLootDrop(page, entry, opensAt);
      await page.goto('/');
      const article = page.locator(`[data-entry-id="${entry.id}"]`);
      await expect(article).toHaveAttribute('aria-label', 'Sealed Loot Drop');
      await article.evaluate((element, past) => {
        window.scrollTo({
          top: window.scrollY + element.getBoundingClientRect().bottom + past,
          behavior: 'instant',
        });
      }, past);
      await expect(article).not.toBeInViewport();
      await page.waitForTimeout(500);
      const from = await page.evaluate(() => {
        const reading = [...document.querySelectorAll('article[data-entry-id]')].find((each) => {
          const { top, bottom } = each.getBoundingClientRect();
          return bottom > 200 && top < innerHeight;
        });
        if (!reading) throw new Error('No entry on screen');
        const tops: number[] = [];
        (window as unknown as { __tops: number[] }).__tops = tops;
        // A task posted from a frame runs once that frame is laid out, so this is what was painted.
        const painted = new MessageChannel();
        painted.port1.onmessage = () => tops.push(Math.round(reading.getBoundingClientRect().top));
        const tick = () => {
          painted.port2.postMessage(null);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        return window.scrollY;
      });
      expect(Date.now(), 'still sealed as the watch starts').toBeLessThan(opensAt.getTime());

      await expect(article).toHaveAttribute('aria-label', new RegExp(`^${title}`), {
        timeout: 15_000,
      });
      await expect(page.getByText('A Loot Drop opened')).toBeAttached();
      await page.waitForTimeout(500);
      const { tops, to } = await page.evaluate(() => ({
        tops: (window as unknown as { __tops: number[] }).__tops,
        to: window.scrollY,
      }));
      // The row did go in above: the browser moved the scroll, not the page.
      expect(to).not.toBe(from);
      expect(tops.length).toBeGreaterThan(30);
      expect([...new Set(tops)]).toHaveLength(1);
    });
});

/** Watches a new sealed card: the card's own fade, and each part of its star. */
const cardParts = (card: string) => ({
  card,
  trail: `${card} use[href$="#trail"]`,
  lit: `${card} svg > path`,
  front: `${card} use[href$="#front"]`,
});

/** The question that repeats the date, answered. */
const sealIt = (page: Page) =>
  page
    .getByRole('alertdialog', { name: 'Seal this Loot Drop?' })
    .getByRole('button', { name: 'Seal it' })
    .click();

/** Seals a new entry for a month from capture, as F-06 does. */
async function sealFromCapture(page: Page, caption: string, testInfo: TestInfo) {
  await page.getByRole('button', { name: 'Write' }).click();
  await page.getByRole('menuitem', { name: 'New entry' }).click();
  await expect(page.getByRole('textbox', { name: 'Entry text' })).toBeFocused();
  await page.keyboard.type(caption);
  const phone = testInfo.project.name === 'phone';
  if (phone) await page.getByRole('button', { name: 'Seal', exact: true }).click();
  const seal = phone
    ? page.getByRole('dialog', { name: 'Seal as Loot Drop' })
    : page.getByRole('region', { name: 'Seal as Loot Drop' });
  await seal.getByText('In a month').click();
  await seal.getByRole('button', { name: 'Seal it' }).click();
  await sealIt(page);
}

/** Seals a saved entry from its ⋯ menu (task 4.21), for a month. */
async function sealFromMenu(page: Page, title: string) {
  await page.goto('/');
  await page.getByRole('button', { name: `More actions for ${title}` }).click();
  await page.getByRole('menuitem', { name: 'Seal as Loot Drop' }).click();
  const panel = page.getByRole('dialog', { name: 'Seal as Loot Drop' });
  await panel.getByText('In a month').click();
  await panel.getByRole('button', { name: 'Seal it' }).click();
  await sealIt(page);
  await expect(panel).toBeHidden();
}

/** How much of a line is still covered, from its clip-path's right inset. Not clipped is all of it shown. */
const covered = (look: string) => Number(/inset\(\S+ ([\d.]+)%/.exec(look)?.[1] ?? 0);

test.describe('sealing', () => {
  test('from capture: the new card fades in and its trail draws, within 600 ms of the sheet going', async ({
    page,
    journal,
  }, testInfo) => {
    // The new card's id isn't known before the save, so the ones already there are marked first.
    await page.addInitScript(
      watchParts,
      cardParts('article[aria-label="Sealed Loot Drop"]:not([data-known])'),
    );
    await page.goto('/');
    await expect(page.locator('article[data-entry-id]').first()).toBeVisible();
    await page.evaluate(() => {
      document.querySelectorAll('article').forEach((card) => card.setAttribute('data-known', ''));
      if (window.__moment) window.__moment.frames.length = 0;
    });
    await sealFromCapture(page, uniqueCaption('Sealing'), testInfo);
    await expect(page.getByText('Sealed as a Loot Drop.', { exact: false })).toBeVisible();
    expect(journal.created).toHaveLength(1);
    const card = page.locator(`[data-entry-id="${journal.created[0]}"]`);
    await expect(card).toBeFocused();
    await page.waitForTimeout(700);
    await expect(card).toHaveCSS('opacity', '1');

    const record = await watched(page);
    const fade = changes(record, 'card').filter((change) => !change.look.startsWith('0.000'));
    const trail = changes(record, 'trail').filter((change) => change.look.includes('inset'));
    // From the first frame that shows any of the card to the last that changes the trail.
    const lasted = (trail.at(-1)?.at ?? 0) - (fade[0]?.at ?? 0);
    console.log(
      `sealing: ${Math.round(lasted)} ms, layout shift ${record.shiftOutsideInput.toFixed(4)}`,
    );
    expect(lasted).toBeGreaterThan(300);
    expect(lasted).toBeLessThanOrEqual(600 + FRAMES);
    // The card never moved. The trail was covered, then drawn, and never covered again.
    for (const change of changes(record, 'card')) expect(change.look).toMatch(/ at 0\.0,0\.0$/);
    const left = trail.map((change) => covered(change.look));
    expect(left[0]).toBeGreaterThan(90);
    expect(left).toEqual([...left].sort((a, b) => b - a));
    expect(record.shiftOutsideInput).toBeLessThanOrEqual(0.1);
  });

  test('from the ⋯ menu: the light rides out to today’s place, and a tap on the card opens it at once', async ({
    page,
    request,
    journal,
  }) => {
    const title = uniqueCaption('Sealing menu');
    const entry = await makeEntry(request, journal, title, 5);
    await page.addInitScript(watchParts, cardParts(`[data-entry-id="${entry.id}"] div:has(> a)`));
    await sealFromMenu(page, title);
    await page.waitForTimeout(700);
    const record = await watched(page);
    // Only what could be seen: until the panel has gone the card waits under it at opacity 0.
    record.frames = record.frames.filter(({ parts }) => !parts.card?.startsWith('0.000'));
    const front = changes(record, 'front');
    const lit = changes(record, 'lit');
    // It set out at the star, left of its place, rode there and stopped.
    const xs = front.map((change) => Number(/at (-?[\d.]+),/.exec(change.look)?.[1]));
    expect(xs[0]).toBeLessThan(0);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(xs.at(-1)).toBe(0);
    expect(covered(lit.at(-1)?.look ?? '')).toBe(0);
    await expect(page.getByText(title)).toHaveCount(0);

    // Sealed again, a later day away: the same card, tapped while its trail draws.
    const second = uniqueCaption('Sealing tap');
    const other = await makeEntry(request, journal, second, 5);
    await page.addInitScript((id) => {
      const wait = () => {
        const front = document.querySelector(`[data-entry-id="${id}"] use[href$="#front"]`);
        if (!front || front.getAnimations().length === 0) return void requestAnimationFrame(wait);
        const card = front.closest('a');
        const box = card?.getBoundingClientRect();
        const under = box && document.elementFromPoint(box.left + 40, box.top + box.height / 2);
        (window as unknown as { __tapped: boolean }).__tapped = Boolean(card?.contains(under!));
        (under?.closest('a') as HTMLElement | null)?.click();
      };
      requestAnimationFrame(wait);
    }, other.id);
    await sealFromMenu(page, second);
    await expect(page).toHaveURL(new RegExp(`/entries/${other.id}$`));
    expect(await page.evaluate(() => (window as unknown as { __tapped: boolean }).__tapped)).toBe(
      true,
    );
    await expect(page.getByRole('button', { name: 'Extend the seal' })).toBeVisible();
  });

  test('with reduced motion the card fades in within 150 ms, already drawn, and nothing moves', async ({
    page,
    request,
    journal,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const title = uniqueCaption('Sealing still');
    const entry = await makeEntry(request, journal, title, 5);
    await page.addInitScript(watchParts, cardParts(`[data-entry-id="${entry.id}"] div:has(> a)`));
    await sealFromMenu(page, title);
    await page.waitForTimeout(400);
    const record = await watched(page);
    expect(record.ends.card, 'the length of its fade').toBe(150);
    // One look each: the trail, its lit part and the light are drawn once, in their places.
    for (const part of ['trail', 'lit', 'front']) expect(changes(record, part)).toHaveLength(1);
    const wrapper = page.locator(`[data-entry-id="${entry.id}"] div:has(> a)`).last();
    await expect(wrapper).toHaveCSS('opacity', '1');
  });
});

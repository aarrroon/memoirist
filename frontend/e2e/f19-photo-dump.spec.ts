import { expectAccessible } from './axe';
import { datedJpeg, DEV_USER, DEV_USER_HEADER, expect, test } from './fixtures';

// F-19 Photo dump (docs/USER_FLOWS.md, D-34), task 4.24: Photo dump opens the picker in the same tap (DW-08); the
// photos are grouped by the day they were taken and prepared in our worker while the plan shows (REVIEW.md #4); a
// wrong pick can be left out (FT-15); File them makes one backdated entry per day, each photo with its smaller copies
// (D-43). Nothing loads from another server (design.md §6). The journal fixture erases what it files.
test('F-19: a photo dump from the Write menu, with one left out, files an entry per day', async ({
  page,
  journal,
  request,
}) => {
  const [first, second, wrong] = [
    await datedJpeg(page, '2026:10:20 10:00:00'),
    await datedJpeg(page, '2026:10:22 09:00:00'),
    await datedJpeg(page, '2026:10:22 18:00:00'),
  ];
  const hosts = new Set<string>();
  page.on('request', (request) => {
    // blob: and data: URLs (the tray's previews) go to no host.
    const url = new URL(request.url());
    if (url.protocol.startsWith('http')) hosts.add(url.host);
  });
  const workers: string[] = [];
  page.on('worker', (worker) => workers.push(worker.url()));

  await page.goto('/');
  await expect(page.locator('main article').first()).toBeVisible();

  // One tap on Photo dump opens the sheet and the picker together.
  await page.getByRole('button', { name: 'Write', exact: true }).filter({ visible: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'Photo dump' }).click();
  await (
    await chooser
  ).setFiles([
    { name: 'first.jpg', mimeType: 'image/jpeg', buffer: first },
    { name: 'second.jpg', mimeType: 'image/jpeg', buffer: second },
    { name: 'wrong.jpg', mimeType: 'image/jpeg', buffer: wrong },
  ]);

  const sheet = page.getByRole('dialog', { name: 'Photo dump' });
  await expect(sheet.getByRole('region', { name: /^Tuesday 20 October( 2026)?$/ })).toBeVisible();
  await expect(sheet.getByRole('region', { name: /^Thursday 22 October( 2026)?$/ })).toBeVisible();
  // Prepared while the plan shows: the count reaches the plain total once all three are ready.
  await expect(sheet.getByText('3 photos', { exact: true })).toBeVisible();
  expect(workers.some((url) => url.includes('prepare.worker'))).toBe(true);
  await expectAccessible(page, 'the photo dump sheet');

  // Leave out the wrong pick; focus goes to the photo after it (here, the one before, as it was last).
  await sheet
    .getByRole('button', { name: /^Photo 2 of 2, Thursday 22 October( 2026)?\. Options$/ })
    .click();
  await page.getByRole('button', { name: 'Leave out' }).click();
  await expect(
    sheet.getByRole('button', { name: /^Photo 1 of 1, Thursday 22 October( 2026)?\. Options$/ }),
  ).toBeFocused();
  await expect(sheet.getByText('2 photos', { exact: true }).first()).toBeVisible();

  await sheet.getByRole('button', { name: 'File them' }).click();
  await expect(sheet).toBeHidden({ timeout: 20_000 });
  // Both days are in the week of Monday 19 October. The photos were taken in 2026, so from 2027 every day and week
  // name ends in the year (formatDay and formatWeekRange, task 4.23); the names allow it.
  await expect(
    page.getByText(/^Filed 2 entries in the week of 19–25 October( 2026)?$/),
  ).toBeVisible();

  // One entry per day, each photo with the copies the worker made (D-43), and nothing from another host.
  expect(journal.created).toHaveLength(2);
  for (const id of journal.created) {
    const saved = await request.get(`/api/v1/entries/${id}`, {
      headers: { [DEV_USER_HEADER]: DEV_USER },
    });
    const body = (await saved.json()) as {
      entryDate: string;
      media: { thumbnailUrl: string | null; screenUrl: string | null }[];
    };
    expect(['2026-10-20', '2026-10-22']).toContain(body.entryDate);
    expect(body.media).toHaveLength(1);
    expect(body.media[0]?.thumbnailUrl).not.toBeNull();
    expect(body.media[0]?.screenUrl).not.toBeNull();
  }
  // localhost:5173 for the app and its API; :8333 is SeaweedFS's presigned photo URLs, the app's own storage.
  expect([...hosts].filter((host) => !/^localhost:(5173|8333)$/.test(host))).toEqual([]);
});

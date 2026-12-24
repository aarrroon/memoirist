import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { useUiStore } from '../../stores/ui';
import { fakeBackend } from '../../test/msw/capture';
import { server } from '../../test/msw/server';
import { renderApp } from '../../test/render';
import { resetPreparer } from './prepare';

// Task 4.24 (REVIEW.md #4, F-03 step 4.2): photos are prepared when they are picked, not at Save; a diary-page mark
// prepares one again; Save counts the photos and each tile says how it is going; and when the worker can't start,
// the page prepares them itself. jsdom has no Worker, which is that fallback already; one test stubs a Worker that
// fails to load. The feed behind the sheet is the fake backend's, which keeps the sample's sealed Loot Drop (D-10).

// Shrinking needs a canvas, which jsdom lacks: the stand-in returns the file and counts the calls.
const compress = vi.hoisted(() =>
  vi.fn<(file: File, options?: object) => Promise<File>>((file) => Promise.resolve(file)),
);
vi.mock('browser-image-compression', () => ({ default: compress }));

// Uploads held until the test lets each one go, counting how many are under way at once. (The fake backend can't
// answer late itself: under jsdom a multipart request whose answer waits ends in "Premature close".) Held, not
// delayed by a timer: on a loaded machine a timer let the save finish between two checks, and the test failed.
const uploading = vi.hoisted(() => ({
  held: false,
  waiting: [] as (() => void)[],
  now: 0,
  most: 0,
}));
vi.mock('../../api/entries', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/entries')>();
  return {
    ...real,
    uploadMedia: async (...args: Parameters<typeof real.uploadMedia>) => {
      uploading.now++;
      uploading.most = Math.max(uploading.most, uploading.now);
      try {
        if (uploading.held) await new Promise<void>((go) => uploading.waiting.push(go));
        return await real.uploadMedia(...args);
      } finally {
        uploading.now--;
      }
    },
  };
});

const NOW = new Date('2026-11-24T12:47:00Z');
let backend: ReturnType<typeof fakeBackend>;

beforeAll(async () => {
  await import('./CaptureView');
}, 60_000);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  backend = fakeBackend();
  server.use(...backend.handlers);
  compress.mockClear();
  resetPreparer();
  Object.assign(uploading, { held: false, now: 0, most: 0 });
});

afterEach(() => {
  // Let go of any upload a test still holds.
  uploading.held = false;
  uploading.waiting.splice(0).forEach((go) => go());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useUiStore.setState({
    capture: null,
    opener: null,
    landing: null,
    announcement: null,
    captureShown: false,
  });
  localStorage.clear();
});

const photoFile = (name: string) => new File([new Uint8Array(2048)], name, { type: 'image/jpeg' });

async function openCapture() {
  const user = userEvent.setup();
  renderApp('/?write=entry');
  const sheet = await screen.findByRole('dialog', { name: 'New entry' }, { timeout: 10_000 });
  await within(sheet).findByRole('button', { name: /Memory date/ });
  return { user, sheet };
}

const saveButton = (sheet: HTMLElement) =>
  within(sheet).getByRole('button', { name: /^(Save|Try again)$/ });
const shrinks = (name: string) =>
  compress.mock.calls.filter(([file]) => file.name === name).map(([, options]) => options);

describe('photos in capture (task 4.24)', { timeout: 20_000 }, () => {
  test('a photo is prepared once, when it is picked, and Save only uploads it', async () => {
    const { user, sheet } = await openCapture();
    await user.upload(within(sheet).getByLabelText('Add photos'), photoFile('beach.jpg'));
    await within(sheet).findByRole('button', { name: 'Photo 1 of 1. Options' });

    // Prepared before anything is saved: the photo setting, 2560 px.
    await waitFor(() => expect(shrinks('beach.jpg')).toHaveLength(1));
    expect(shrinks('beach.jpg')[0]).toMatchObject({ maxWidthOrHeight: 2560 });
    expect(backend.state.calls).toEqual([]);

    await user.click(saveButton(sheet));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(shrinks('beach.jpg')).toHaveLength(1);
    expect(backend.state.calls.filter((c) => c.path.endsWith('/media'))).toHaveLength(1);
  });

  test('marking it a diary page prepares it again, gently; marking it back reuses the first', async () => {
    const { user, sheet } = await openCapture();
    await user.upload(within(sheet).getByLabelText('Add photos'), photoFile('notebook.jpg'));
    await user.click(await within(sheet).findByRole('button', { name: 'Photo 1 of 1. Options' }));
    await user.click(await screen.findByRole('button', { name: 'Mark as a diary page' }));
    await waitFor(() => expect(shrinks('notebook.jpg')).toHaveLength(2));
    expect(shrinks('notebook.jpg')[1]).toMatchObject({ maxWidthOrHeight: 4096 });

    await user.click(within(sheet).getByRole('button', { name: 'Diary page 1 of 1. Options' }));
    await user.click(await screen.findByRole('button', { name: 'Mark as a photo' }));
    await user.click(within(sheet).getByRole('button', { name: 'Photo 1 of 1. Options' }));
    await user.click(await screen.findByRole('button', { name: 'Mark as a diary page' }));

    await user.click(saveButton(sheet));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // Two preparations in all: one per purpose, kept for the next mark and for the upload.
    expect(shrinks('notebook.jpg')).toHaveLength(2);
    expect(backend.state.calls.find((c) => c.path.endsWith('/media'))?.body).toMatchObject({
      purpose: 'PAGE_SCAN',
    });
  });

  test('Save counts the photos as they upload, two at a time, and each says Waiting, Uploading or Saved', async () => {
    const { user, sheet } = await openCapture();
    uploading.held = true;
    await user.upload(within(sheet).getByLabelText('Add photos'), [
      photoFile('a.jpg'),
      photoFile('b.jpg'),
      photoFile('c.jpg'),
    ]);
    await within(sheet).findByRole('button', { name: 'Photo 3 of 3. Options' });

    await user.click(saveButton(sheet));
    expect(await within(sheet).findByText('Saving… 0 of 3 photos')).toBeVisible();
    await waitFor(() => expect(within(sheet).getAllByText('Uploading')).toHaveLength(2));
    expect(within(sheet).getByText('Waiting')).toBeVisible();
    expect(uploading.now).toBe(2);

    // The first upload ends: the count moves, its tile says Saved, and the third photo takes its place.
    uploading.waiting.shift()?.();
    expect(await within(sheet).findByText('Saving… 1 of 3 photos')).toBeVisible();
    expect(within(sheet).getByText('Saved')).toBeVisible();
    await waitFor(() => expect(within(sheet).getAllByText('Uploading')).toHaveLength(2));
    expect(within(sheet).queryByText('Waiting')).not.toBeInTheDocument();

    uploading.held = false;
    uploading.waiting.splice(0).forEach((go) => go());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(uploading.most).toBe(2);
    // The order is still the tray's, whichever upload finished first.
    const order = backend.state.calls.find((c) => c.path.endsWith('/media/order'));
    expect(order?.body).toEqual({ mediaIds: ['media-new-1', 'media-new-2', 'media-new-3'] });
  });

  test('when the worker fails to load, the page prepares the photo itself and Save still finishes', async () => {
    // A Worker whose script never loads: it reports an error and never answers (decision 18's fallback).
    class BrokenWorker extends EventTarget {
      constructor() {
        super();
        setTimeout(() => this.dispatchEvent(new Event('error')), 0);
      }
      postMessage() {}
      terminate() {}
    }
    vi.stubGlobal('Worker', BrokenWorker);
    const { user, sheet } = await openCapture();
    await user.upload(within(sheet).getByLabelText('Add photos'), photoFile('kept.jpg'));
    await within(sheet).findByRole('button', { name: 'Photo 1 of 1. Options' });
    await waitFor(() => expect(shrinks('kept.jpg')).toHaveLength(1));

    await user.click(saveButton(sheet));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(backend.state.calls.find((c) => c.path.endsWith('/media'))?.body).toMatchObject({
      name: 'kept.jpg',
    });
  });
});

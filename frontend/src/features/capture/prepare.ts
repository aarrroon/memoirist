import { transfer, wrap, type Remote } from 'comlink';
import {
  fileProblem,
  isImageType,
  preparePictureHere,
  type PhotoCopies,
  type PicturePurpose,
  type PreparedPicture,
} from '../../lib/files';
import type { PrepareApi } from './prepare.worker';
import { toFile, toSent, type SentPicture } from './sentFile';

// Photos are prepared as soon as they are picked (task 4.24, decision 18, REVIEW.md #4): shrunk for their purpose and
// given their copies (D-43) while the user types or looks over the dump's plan, so Save only uploads. Before, a 12 MP
// photo kept the sheet on "Saving…" for 11 to 17 s with Chrome's 4x slow-down, all of it this work on the page's thread.
//
// The work runs in our own module worker (prepare.worker.ts), called through comlink (decision 44), one photo at a
// time so a dump of 30 photos doesn't decode 30 at once. When the worker can't start (no module workers, a blocked
// script) or fails on a photo (Safari's library path needs the DOM), the photo is prepared on the page's own thread
// instead, after a yield, so a tap between two photos still lands (decision 18).
//
// The type-only import of prepare.worker.ts brings no worker code into this chunk; only the `new URL` below does, as a
// separate file that Vite bundles and serves from the app's own origin (design.md §6).

/** A picture prepared for its purpose: the result is kept, so a retry or a Save never does the work again. */
const preparedFor = new WeakMap<File, Map<PicturePurpose, Promise<PreparedPicture>>>();

/** One photo at a time, in the order they were picked. */
let queue: Promise<unknown> = Promise.resolve();

/** Lets the browser handle input and draw between two photos prepared on the page's thread (decision 18). */
const yieldToPage = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

interface Preparer {
  prepare: (file: File, purpose: PicturePurpose) => Promise<PreparedPicture>;
}

/** The page's own thread: the fallback, never throws (a failed shrink keeps the original, a failed copy is left out). */
const onThePage: Preparer = {
  prepare: async (file, purpose) => {
    await yieldToPage();
    return preparePictureHere(file, purpose);
  },
};

let preparer: Preparer | null = null;

// TODO(human) PRACTICE: Write startWorker(): start our module worker and return a Preparer that sends it each photo
//   through comlink with its bytes transferred, or null when the worker can't start (`new Worker` throws: no Worker,
//   no module workers). A worker whose script fails to load must not leave a Save waiting for ever, and a photo the
//   worker can't prepare (it throws) must still be prepared, on the page (onThePage). Once the worker has failed to
//   load, every later photo goes to the page directly.
// Hint: Vite finds the worker only when `new URL('./prepare.worker.ts', import.meta.url)` is written inside
//   `new Worker(…, { type: 'module' })`. comlink's `wrap` gives a proxy whose calls return promises, and
//   `transfer(value, [buffers])` moves the ArrayBuffers instead of copying them. A comlink call to a dead worker never
//   settles, so race it against a promise that rejects on the Worker's 'error' event. Measure with a PerformanceObserver
//   for 'longtask' entries: on the page, each photo was blocks of up to 2.1 s at 4x; in the worker, none over 200 ms.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
function startWorker(): Preparer | null {
  let worker: Worker;
  try {
    worker = new Worker(new URL('./prepare.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
  const remote: Remote<PrepareApi> = wrap<PrepareApi>(worker);
  let broken = false;
  const failed = new Promise<never>((_, reject) => {
    worker.addEventListener('error', () => {
      broken = true;
      reject(new Error('The photo worker stopped.'));
    });
  });
  // Nobody may be waiting when it fails: that is not an unhandled rejection.
  failed.catch(() => {});
  return {
    prepare: async (file, purpose) => {
      if (broken) return onThePage.prepare(file, purpose);
      try {
        const sent = await toSent(file);
        const back: SentPicture = await Promise.race([
          remote.prepare(transfer(sent, [sent.buffer]), purpose),
          failed,
        ]);
        const copies: PhotoCopies = {};
        if (back.copies.thumbnail) copies.thumbnail = toFile(back.copies.thumbnail);
        if (back.copies.screen) copies.screen = toFile(back.copies.screen);
        return { file: toFile(back.file), copies };
      } catch {
        // The worker couldn't do this one (or has stopped): the page does it, from the original, which was never
        // moved (only a copy of its bytes was transferred).
        return onThePage.prepare(file, purpose);
      }
    },
  };
}
// └── END ANSWER ▲ ──

/** For tests: forget the worker, so the next photo starts it again (or falls back). */
export function resetPreparer() {
  preparer = null;
  queue = Promise.resolve();
}

/** The picture's copies that pass the 25 MB check (D-17); one that wouldn't is left out, and screens use the next
 *  size up (D-43). */
function usable(prepared: PreparedPicture): PreparedPicture {
  const copies: PhotoCopies = {};
  if (prepared.copies.thumbnail && !fileProblem(prepared.copies.thumbnail))
    copies.thumbnail = prepared.copies.thumbnail;
  if (prepared.copies.screen && !fileProblem(prepared.copies.screen))
    copies.screen = prepared.copies.screen;
  return { file: prepared.file, copies };
}

/**
 * The picture as it will be uploaded, prepared once for each purpose: started when a photo is picked, and again only
 * when it is marked as a diary page (a gentler shrink, D-20). Marking it back as a photo reuses the first result.
 * A voice note needs no work and comes back as it is.
 */
export function preparePicture(file: File, purpose: PicturePurpose): Promise<PreparedPicture> {
  if (!isImageType(file.type)) return Promise.resolve({ file, copies: {} });
  let byPurpose = preparedFor.get(file);
  if (!byPurpose) {
    byPurpose = new Map();
    preparedFor.set(file, byPurpose);
  }
  const kept = byPurpose.get(purpose);
  if (kept) return kept;
  const job = queue.then(() => {
    preparer ??= startWorker() ?? onThePage;
    return preparer.prepare(file, purpose);
  });
  queue = job.catch(() => {});
  const made = job.then(usable);
  byPurpose.set(purpose, made);
  return made;
}

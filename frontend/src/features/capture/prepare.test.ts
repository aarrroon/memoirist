import { expose, transfer } from 'comlink';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { PicturePurpose } from '../../lib/files';
import { preparePicture, resetPreparer } from './prepare';
import type { SentFile, SentPicture } from './sentFile';

// Preparing photos when picked (task 4.24, decisions 18 and 44): through our worker with comlink when it starts, on the
// page when it can't, once per photo and purpose. The worker here is a stand-in on a MessageChannel that speaks
// comlink's real protocol, so the call, the transfer of the bytes and the answer are the real ones.

const compress = vi.hoisted(() => vi.fn((file: File) => Promise.resolve(file)));
vi.mock('browser-image-compression', () => ({ default: compress }));

const photo = (name: string) => new File([new Uint8Array(2048)], name, { type: 'image/jpeg' });

/** What the stand-in worker received, and whether its bytes came as an ArrayBuffer (a transfer or a clone). */
const received: { name: string; purpose: PicturePurpose; isBuffer: boolean }[] = [];

/** A Worker that runs a comlink API on the other end of a MessageChannel. */
function workerRunning(prepare: (sent: SentFile, purpose: PicturePurpose) => Promise<SentPicture>) {
  return class LoopbackWorker extends EventTarget {
    private port: MessagePort;
    constructor() {
      super();
      const channel = new MessageChannel();
      this.port = channel.port1;
      this.port.addEventListener('message', (event) =>
        this.dispatchEvent(new MessageEvent('message', { data: event.data as unknown })),
      );
      this.port.start();
      expose({ prepare }, channel.port2);
    }
    postMessage(message: unknown, transfers: Transferable[] = []) {
      this.port.postMessage(message, transfers);
    }
    terminate() {
      this.port.close();
    }
  };
}

/** The stand-in worker's answer: the file renamed, so a test can see the worker made it, and a thumbnail. */
function shrunkInTheWorker(sent: SentFile, purpose: PicturePurpose): Promise<SentPicture> {
  received.push({
    name: sent.name,
    purpose,
    // The tag, not instanceof: the channel is Node's, so its ArrayBuffer is from another realm than jsdom's.
    isBuffer: Object.prototype.toString.call(sent.buffer) === '[object ArrayBuffer]',
  });
  const thumbnail = { ...sent, buffer: new ArrayBuffer(16), name: `${sent.name}-thumbnail` };
  const picture = { file: { ...sent, name: `worker-${sent.name}` }, copies: { thumbnail } };
  return Promise.resolve(transfer(picture, [picture.file.buffer, thumbnail.buffer]));
}

beforeEach(() => {
  compress.mockClear();
  received.length = 0;
  resetPreparer();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('preparePicture', () => {
  test('in the worker: the bytes go over and the shrunk file and its copies come back as files', async () => {
    vi.stubGlobal('Worker', workerRunning(shrunkInTheWorker));
    const prepared = await preparePicture(photo('beach.jpg'), 'PHOTO');
    expect(received).toEqual([{ name: 'beach.jpg', purpose: 'PHOTO', isBuffer: true }]);
    expect(prepared.file).toBeInstanceOf(File);
    expect(prepared.file.name).toBe('worker-beach.jpg');
    expect(prepared.copies.thumbnail?.size).toBe(16);
    // Nothing was done on the page.
    expect(compress).not.toHaveBeenCalled();
  });

  test('once per photo and purpose: a second call, or a retry, gets the same result', async () => {
    vi.stubGlobal('Worker', workerRunning(shrunkInTheWorker));
    const file = photo('once.jpg');
    const first = preparePicture(file, 'PHOTO');
    expect(preparePicture(file, 'PHOTO')).toBe(first);
    await first;
    // A diary page is prepared again, with its own purpose; marking it back reuses the first.
    await preparePicture(file, 'PAGE_SCAN');
    expect(preparePicture(file, 'PHOTO')).toBe(first);
    expect(received.map((r) => r.purpose)).toEqual(['PHOTO', 'PAGE_SCAN']);
  });

  test('a voice note needs no work and is never sent to the worker', async () => {
    vi.stubGlobal('Worker', workerRunning(shrunkInTheWorker));
    const voice = new File([new Uint8Array(10)], 'v.webm', { type: 'audio/webm' });
    expect(await preparePicture(voice, 'PHOTO')).toEqual({ file: voice, copies: {} });
    expect(received).toEqual([]);
  });

  test('when no worker can start, the page prepares it (decision 18)', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('Module workers are not supported');
        }
      },
    );
    const file = photo('page-thread.jpg');
    const prepared = await preparePicture(file, 'PHOTO');
    expect(compress).toHaveBeenCalledTimes(1);
    expect(prepared.file).toBe(file);
  });

  test('a worker that fails to load never leaves a photo waiting, and later photos go to the page', async () => {
    let made = 0;
    vi.stubGlobal(
      'Worker',
      class extends EventTarget {
        constructor() {
          super();
          made++;
          setTimeout(() => this.dispatchEvent(new Event('error')), 0);
        }
        postMessage() {}
        terminate() {}
      },
    );
    await preparePicture(photo('first.jpg'), 'PHOTO');
    await preparePicture(photo('second.jpg'), 'PHOTO');
    expect(compress).toHaveBeenCalledTimes(2);
    expect(made).toBe(1);
  });

  test('a photo the worker throws on is prepared on the page instead (Safari needs the DOM to decode)', async () => {
    vi.stubGlobal(
      'Worker',
      workerRunning(() => Promise.reject(new Error('Image is not defined'))),
    );
    const file = photo('safari.jpg');
    const prepared = await preparePicture(file, 'PHOTO');
    expect(compress).toHaveBeenCalledTimes(1);
    expect(prepared.file).toBe(file);
  });

  test('one at a time, in the order picked', async () => {
    const order: string[] = [];
    vi.stubGlobal(
      'Worker',
      workerRunning(async (sent, purpose) => {
        order.push(`start ${sent.name}`);
        await new Promise((resolve) => setTimeout(resolve, 10));
        order.push(`end ${sent.name}`);
        return shrunkInTheWorker(sent, purpose);
      }),
    );
    await Promise.all([
      preparePicture(photo('1.jpg'), 'PHOTO'),
      preparePicture(photo('2.jpg'), 'PHOTO'),
    ]);
    expect(order).toEqual(['start 1.jpg', 'end 1.jpg', 'start 2.jpg', 'end 2.jpg']);
  });
});

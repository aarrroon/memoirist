import { expose, transfer } from 'comlink';
import { preparePictureHere, type PhotoCopies, type PicturePurpose } from '../../lib/files';
import { toFile, toSent, type SentFile, type SentPicture } from './sentFile';

// Our own module worker (task 4.24, decision 44): it shrinks a picked photo and makes its copies (D-43) away from the
// page's thread, so typing and scrolling never wait for it (REVIEW.md #4). Vite bundles it from this file into its own
// chunk, so it loads from the app's origin and calls no other server (design.md §6). browser-image-compression sees
// it is in a worker and compresses directly, on an OffscreenCanvas.
//
// The page calls it through comlink (prepare.ts). The bytes travel as ArrayBuffers in the transfer list both ways
// (sentFile.ts): moved, not copied, so a 12 MP photo isn't held twice. The photo's date was read on the page first
// (D-34), because shrinking drops its EXIF.

const api = {
  /** Shrinks the photo for its purpose and makes its copies. Throws when this browser can't do it in a worker
   *  (strict), so the page does it on its own thread instead. */
  async prepare(sent: SentFile, purpose: PicturePurpose): Promise<SentPicture> {
    const prepared = await preparePictureHere(toFile(sent), purpose, true);
    const copies: SentPicture['copies'] = {};
    for (const [size, copy] of Object.entries(prepared.copies) as [keyof PhotoCopies, File][]) {
      copies[size] = await toSent(copy);
    }
    const picture: SentPicture = { file: await toSent(prepared.file), copies };
    // Every buffer goes in the transfer list: the page takes them over and this thread lets them go.
    return transfer(picture, [
      picture.file.buffer,
      ...Object.values(copies).map((copy) => copy.buffer),
    ]);
  },
};

export type PrepareApi = typeof api;

expose(api);

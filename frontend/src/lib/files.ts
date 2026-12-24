import imageCompression from 'browser-image-compression';

// Files picked in capture (D-17, task 4.6). The client checks the type, the size and the count before anything is
// sent, and shrinks photos first: the server keeps Tomcat's default swallow size, so a file far over 25 MB from the
// app could end in a dropped connection instead of a 413 (D-17, decided 2026-11-24).

/** The D-17 allow-list, as the file input's `accept` (frontend.md, Capture and media). HEIC is left out on purpose:
 *  iOS then hands over a JPEG. */
export const ACCEPT = 'image/jpeg,image/png,image/webp,audio/webm,audio/mp4,audio/mpeg';

const ALLOWED = new Set(ACCEPT.split(','));

/** 25 MB per file and 20 media per entry (D-17). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_FILES = 20;

export const isImageType = (type: string) => type.startsWith('image/');

/** Why a file can't be added, in words for the user, or null when it can. */
export function fileProblem(file: { type: string; size: number }): string | null {
  // The declared type is what the server checks too (API_CONTRACT §Media); a parameter such as "; codecs=opus"
  // is cut off first, like the server does.
  const type = (file.type.split(';')[0] ?? '').trim().toLowerCase();
  if (!ALLOWED.has(type)) return 'This kind of file can’t be added. Use a JPEG, PNG or WebP photo.';
  if (file.size > MAX_FILE_BYTES) return 'This file is over 25 MB.';
  return null;
}

/** What a picture is for, which decides how hard it is shrunk (D-20): the upload's `purpose`. */
export type PicturePurpose = 'PHOTO' | 'PAGE_SCAN';

// Task 4.13 (TECH_STACK §3 Media): a diary page is shrunk more gently than a photo, so small handwriting stays
// readable when it is zoomed, and later read on a tap (D-20, Phase 4). Both stay far under the 25 MB of D-17.
const SETTINGS: Record<
  PicturePurpose,
  { maxSizeMB: number; maxWidthOrHeight: number; initialQuality: number }
> = {
  PHOTO: { maxSizeMB: 2, maxWidthOrHeight: 2560, initialQuality: 0.85 },
  PAGE_SCAN: { maxSizeMB: 6, maxWidthOrHeight: 4096, initialQuality: 0.92 },
};

/**
 * A photo shrunk and re-encoded for upload: at most 2560 px on its long side and about 2 MB, in its own format, or
 * at most 4096 px and about 6 MB for a diary page. Re-encoding applies the photo's rotation, so the size the server
 * reads is the size as seen (D-17), and drops its EXIF, so its date must be read first (lib/photoDate.ts, D-34).
 * Since task 4.24 capture prepares it as soon as it is picked, in our own worker (features/capture/prepare.ts), and
 * again only if it is marked as a diary page. When the browser can't shrink it (an old browser, a broken file), the
 * original is returned and the size check decides; with `strict` (the worker) the error is thrown instead, so the
 * page can try again on its own thread. Anything that isn't a photo is returned as it is.
 */
export async function shrinkPhoto(
  file: File,
  purpose: PicturePurpose = 'PHOTO',
  strict = false,
): Promise<File> {
  if (!isImageType(file.type)) return file;
  try {
    const shrunk = await imageCompression(file, {
      ...SETTINGS[purpose],
      // Never the library's own worker (task 4.18): it loads the library from cdn.jsdelivr.net, and no page calls
      // another company's server (design.md §6). Task 4.24 runs this whole function in our own worker instead, where
      // the library compresses directly, on an OffscreenCanvas.
      useWebWorker: false,
      fileType: file.type,
    });
    // Never send a bigger file than the one picked: a small PNG can grow when it is re-encoded.
    return shrunk.size < file.size
      ? new File([shrunk], file.name, { type: file.type, lastModified: file.lastModified })
      : file;
  } catch (error) {
    if (strict) throw error;
    return file;
  }
}

// Smaller copies (D-43, task 4.18). When a photo or diary page uploads, the browser also makes a thumbnail and a
// screen copy and sends them in the same request; the server keeps them on the photo's own row. Making them here
// needs no image library on the server (the JDK can't read WebP) and keeps the work off Phase 2's small host.

/**
 * The box each copy fits inside, in pixels (D-43). The thumbnail is 480 px on its longest side, whatever its shape.
 * The screen copy fits inside 1000 × 1250 (task 4.22, decision 17): the feed draws a photo 504 px wide on a laptop at
 * 1x, so 1000 px is the widest copy that stays within 2x of it, and 1250 px is the 4:5 frame (the tallest the swipe
 * draws, DESIGN.md §4 Swipe) at that width. Copies stored before stay as they are.
 */
export const COPY_BOXES = {
  thumbnail: { width: 480, height: 480 },
  screen: { width: 1000, height: 1250 },
} as const;
export type CopySize = keyof typeof COPY_BOXES;

/** The copies that travel with one upload; a size the photo already fits in is left out. */
export type PhotoCopies = Partial<Record<CopySize, File>>;

// TODO(human) PRACTICE: Write fitInside(width, height, box): the longest side, in whole pixels, of the copy that keeps
//   the photo's shape and fits inside `box` (both sides at most the box's), or null when no copy is needed: the photo
//   already fits, or its size can't be read (0, a negative number, NaN or Infinity from a broken file).
//   browser-image-compression takes only `maxWidthOrHeight`, so the answer is what makeCopies passes to it.
// Hint: one scale for both sides, the smaller of box.width / width and box.height / height, never above 1 (a copy
//   never grows). Check: 4000 × 3000 in 1000 × 1250 is 1000 (1000 × 750); 3000 × 4000 is 1250 (937 × 1250); 800 ×
//   600 is null. The side that holds the box lands on it exactly; scale the other one and round it down, multiplying
//   before dividing, so floating point can't turn 1250 into 1249.9999 (or a side one pixel past the box).
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function fitInside(
  width: number,
  height: number,
  box: { width: number; height: number },
): number | null {
  if (![width, height].every((side) => Number.isFinite(side) && side > 0)) return null;
  const byWidth = box.width / width;
  const byHeight = box.height / height;
  if (byWidth >= 1 && byHeight >= 1) return null;
  const [copyWidth, copyHeight] =
    byWidth <= byHeight
      ? [box.width, Math.floor((height * box.width) / width)]
      : [Math.floor((width * box.height) / height), box.height];
  return Math.max(copyWidth, copyHeight);
}
// └── END ANSWER ▲ ──

/**
 * The copies a picture of this size needs: one for each box it doesn't already fit inside. A photo that fits gets no
 * copy of that size (D-43), and a size that can't be read (0, NaN, from a broken file) gets none, so the screens fall
 * back to the original.
 */
export function copiesNeeded(width: number, height: number): CopySize[] {
  return (Object.keys(COPY_BOXES) as CopySize[]).filter(
    (size) => fitInside(width, height, COPY_BOXES[size]) !== null,
  );
}

/** A WebP stays WebP; anything else becomes JPEG (D-43): a PNG photo's copy would be several times bigger as PNG. */
export const copyType = (type: string) => (type === 'image/webp' ? 'image/webp' : 'image/jpeg');

/** The picture's size in pixels as the browser decodes it, or null when it can't (jsdom, a broken file). */
async function pictureSize(file: Blob): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

/**
 * Makes the copies of a photo that is about to upload: call it with the file as it is sent (already shrunk, so its
 * rotation is applied and the copies match it). A copy that fails is left out, and the screens use the next size up;
 * with `strict` (the worker, task 4.24) a failure is thrown instead, so the page can make them on its own thread.
 */
export async function makeCopies(file: File, strict = false): Promise<PhotoCopies> {
  if (!isImageType(file.type)) return {};
  const size = await pictureSize(file);
  if (!size) {
    if (strict) throw new Error('The picture could not be decoded here.');
    return {};
  }
  const type = copyType(file.type);
  const base = file.name.replace(/\.[^.]*$/, '');
  const copies: PhotoCopies = {};
  for (const name of copiesNeeded(size.width, size.height)) {
    const longest = fitInside(size.width, size.height, COPY_BOXES[name]);
    if (longest === null) continue;
    try {
      const copy = await imageCompression(file, {
        maxWidthOrHeight: longest,
        initialQuality: 0.82,
        fileType: type,
        // Never the library's own worker, which loads its script from cdn.jsdelivr.net (design.md §6). Since task
        // 4.24 this runs in our own worker when the browser allows it (features/capture/prepare.ts).
        useWebWorker: false,
      });
      copies[name] = new File([copy], `${base}-${name}.${type === 'image/webp' ? 'webp' : 'jpg'}`, {
        type,
        lastModified: file.lastModified,
      });
    } catch (error) {
      if (strict) throw error;
      // No copy of this size: the screens fall back to the next size up (D-43).
    }
  }
  return copies;
}

/** A picture as it will be sent: the file shrunk for its purpose, and its smaller copies (D-43). */
export interface PreparedPicture {
  file: File;
  copies: PhotoCopies;
}

/**
 * Shrinks a picture for its purpose and makes its copies from the result, on whichever thread calls it: our worker
 * (features/capture/prepare.worker.ts, `strict`, so a failure there is retried on the page) or the page itself when
 * the worker can't start (decision 18). Anything that isn't a picture comes back as it is, with no copies.
 */
export async function preparePictureHere(
  file: File,
  purpose: PicturePurpose,
  strict = false,
): Promise<PreparedPicture> {
  const ready = await shrinkPhoto(file, purpose, strict);
  return { file: ready, copies: await makeCopies(ready, strict) };
}

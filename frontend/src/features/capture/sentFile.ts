import type { PhotoCopies } from '../../lib/files';

// How a file crosses between the page and the photo worker (task 4.24): its bytes as an ArrayBuffer, which goes in
// postMessage's transfer list and so is moved, not copied, plus what a File needs besides. Shared by prepare.ts and
// prepare.worker.ts; kept apart from the worker so importing these never runs the worker's code on the page.

export interface SentFile {
  buffer: ArrayBuffer;
  name: string;
  type: string;
  lastModified: number;
}

/** What the worker sends back: the file as it will be uploaded, and its copies (D-43). */
export interface SentPicture {
  file: SentFile;
  copies: Partial<Record<keyof PhotoCopies, SentFile>>;
}

export const toFile = (sent: SentFile) =>
  new File([sent.buffer], sent.name, { type: sent.type, lastModified: sent.lastModified });

export async function toSent(
  file: Blob & { name: string; lastModified: number },
): Promise<SentFile> {
  return {
    buffer: await file.arrayBuffer(),
    name: file.name,
    type: file.type,
    lastModified: file.lastModified,
  };
}

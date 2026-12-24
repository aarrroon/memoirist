import {
  createEntry,
  deleteEntry,
  deleteMedia,
  getEntry,
  reorderMedia,
  updateEntry,
  uploadMedia,
  type Entry,
  type MediaPurpose,
} from '../../api/entries';
import { ApiProblem, problemMessage } from '../../api/problem';
import type { JSONContent } from '@tiptap/react';
import { fileProblem, isImageType, type PreparedPicture } from '../../lib/files';
import { createLimit, UPLOADS_AT_ONCE, type Limit } from '../../lib/limit';
import { updateBody } from './editEntry';
import { preparePicture } from './prepare';

// Capture's save, one flow of several requests (frontend.md, Capture and media; D-12, D-23):
//   create the entry (with the client's own id) or replace it (with the version last read)
//   → remove the photos the user took out → upload each new file, two at a time (task 4.24) → put the final order
// A failed upload doesn't fail the save: the entry keeps what did upload, and the failed items stay in capture with
// Retry and Remove (G-03). Errors from the create or the replace do fail it, so the form can show them.

/** One picture or file in capture's tray, in the order the user sees. */
export interface TrayItem {
  /** Local key for React and dnd-kit; not sent anywhere. */
  key: string;
  /** The file still to upload, as it was picked, or null once it is on the server. */
  file: File | null;
  /** The picture as it will be sent, being prepared since it was picked (task 4.24, prepare.ts): shrunk for its
   *  purpose and with its copies. Started again when it is marked as a diary page. Absent for a voice note. */
  prepared?: Promise<PreparedPicture>;
  /** An object URL for a local file, or the presigned URL of an uploaded one. */
  previewUrl: string;
  mediaType: string;
  /** PAGE_SCAN for a diary page (D-20); chosen before upload, since it can't change afterwards. */
  purpose: MediaPurpose;
  status: 'waiting' | 'uploading' | 'uploaded' | 'failed';
  mediaId: string | null;
  /** Why the last upload failed, in words for the user. */
  error: string | null;
  /** A voice note recorded in this capture (task 4.7): its loudness bars and its length, for its row. Not sent. */
  levels?: number[];
  seconds?: number;
}

/**
 * Everything PUT /entries replaces (D-26). A null field is left out of the JSON, because the generated request type
 * doesn't allow null, and a field left out of a PUT is cleared (API_CONTRACT §Entries): the same effect as sending null.
 */
export interface EntryFields {
  entryDate: string;
  templateId: string | null;
  title: string | null;
  contentJson: JSONContent | null;
  tagIds: string[];
  /** The soundtrack is capture's since task 4.15; the reply isn't edited yet (4.16). A PUT must send both, or they are
   *  cleared. */
  soundtrack: string | null;
  replyToEntryId: string | null;
  /** A photo dump's undated photos (D-34, task 4.13). Sent on create only: the server clears the mark when a PUT
   *  changes the date, and a client never sends it on a PUT. */
  dateUnknown?: boolean;
}

export interface SaveInput {
  /** The id a new entry is created with (crypto.randomUUID(), D-12). */
  clientId: string;
  /** The entry once it exists, and the version last read from it (D-23). */
  saved: { id: string; version: number } | null;
  fields: EntryFields;
  items: TrayItem[];
  /** Uploaded photos the user removed since the last save. */
  removedMediaIds: string[];
}

export interface SaveResult {
  /** The entry as the server has it now, or null when it was empty and has been erased (D-23). */
  entry: Entry | null;
  /** How many files didn't upload. */
  failed: number;
}

/**
 * The tray's items with every picture before every voice note, each group in its own order (a stable split). The
 * swipe shows pictures only, and an entry's first media item names it in lists (D-24), so a voice note recorded before
 * a photo was picked must not go first and turn 'Photo' into 'Voice note' (task 4.7, review fix).
 */
export function picturesFirst(items: TrayItem[]): TrayItem[] {
  return [
    ...items.filter((i) => isImageType(i.mediaType)),
    ...items.filter((i) => !isImageType(i.mediaType)),
  ];
}

/** The file as it will be sent, with its copies (D-43): what was prepared when it was picked (task 4.24), or prepared
 *  now for an item that has none. Prepared once per purpose, so a retry never does the work again. */
const readyToSend = (item: TrayItem & { file: File }): Promise<PreparedPicture> =>
  item.prepared ?? preparePicture(item.file, item.purpose);

/** The longest length the server stores: a day in milliseconds (API_CONTRACT §Media, task 4.26). */
const MAX_DURATION_MS = 24 * 60 * 60 * 1000;

/**
 * A voice note's length as the upload sends it (task 4.26): whole milliseconds, at least 1, at most a day, or
 * undefined for a picture, a note with no measured length, or a measure that isn't a finite number. The server
 * refuses a length on a picture or outside its range, and one bad length must not fail the whole note.
 */
export function recordedMs(item: Pick<TrayItem, 'mediaType' | 'seconds'>): number | undefined {
  if (isImageType(item.mediaType) || item.seconds === undefined || !Number.isFinite(item.seconds)) {
    return undefined;
  }
  return Math.min(MAX_DURATION_MS, Math.max(1, Math.round(item.seconds * 1000)));
}

/**
 * The header's line while a save sends files (task 4.24, BM-08): "Saving… 2 of 5 photos", counting the ones on the
 * server. Voice notes alone are "voice notes"; photos and voice notes together are "files", which fits the bar.
 */
export function sendingLine(sending: TrayItem[]): string {
  const total = sending.length;
  if (total === 0) return 'Saving…';
  const done = sending.filter((i) => i.status === 'uploaded').length;
  const pictures = sending.filter((i) => isImageType(i.mediaType)).length;
  const noun =
    pictures === total
      ? total === 1
        ? 'photo'
        : 'photos'
      : pictures === 0
        ? total === 1
          ? 'voice note'
          : 'voice notes'
        : 'files';
  return `Saving… ${done} of ${total} ${noun}`;
}

/** What a tile or row says under it: its save's progress while one runs, else a failure or a diary page. */
export function itemState(item: TrayItem, sending: boolean): string | null {
  if (item.status === 'failed') return 'Didn’t upload';
  if (sending) {
    if (item.status === 'uploaded') return 'Saved';
    return item.status === 'uploading' ? 'Uploading' : 'Waiting';
  }
  if (item.status === 'uploading') return 'Uploading';
  return item.purpose === 'PAGE_SCAN' && isImageType(item.mediaType) ? 'Diary page' : null;
}

/** Updates one tray item while the save runs, so each thumbnail shows its own progress. */
export type ItemUpdate = (key: string, patch: Partial<TrayItem>) => void;

export interface SaveOptions {
  /** How many uploads may run at once. The photo dump shares one between its entries, so the whole dump uploads two
   *  at a time; capture gets its own. */
  uploads?: Limit;
}

// TODO(human) PRACTICE: Write saveEntry(input, onItem). Follow the order in the comment at the top of this file:
// create (POST with `id: input.clientId`) or replace (PUT with the version), delete removed photos, upload every item
// that isn't uploaded yet (task 4.24: report 'waiting', await readyToSend, which gives the file prepared on pick,
// shrunk for its purpose, with its smaller copies, D-43; then run the upload through `options.uploads`, two at a time,
// reporting 'uploading' once inside the limit, then 'uploaded' with its mediaId or 'failed' with problemMessage; one
// still over 25 MB fails on its item without being sent; Promise.all over the items keeps the tray's order), then PUT
// the order of every uploaded item when there are two or more. A create also sends `dateUnknown: true` when the
// fields ask for it (D-34), never a PUT. The order must name exactly the entry's media, so start from the media list
// in the create or PUT answer, not the tray alone.
// If the entry holds no media and has no title, caption or tags, delete it and return entry: null. When an upload
// failed, read the entry again: media changes never touch the version (API_CONTRACT §Media), so the version from the
// create or PUT answer is still current, but the re-read gives the media list as it really is for the next save.
// Since task 4.21, also read the entry again after a replace (PUT) whose media calls removed, added or reordered
// anything: the PUT answered before those calls, so only the re-read shows the media as they are now.
// Hint: the client id is what makes a retry safe (D-12): a POST whose answer was lost, sent again with the same id,
// gets the same entry back (200) instead of a second one. That is the idempotency key of a bank payment API.
// Let errors from the create or the replace escape (the form shows them); catch only upload errors, per item.
// A photo already deleted elsewhere answers 404 on DELETE, which is the result we wanted.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export async function saveEntry(
  input: SaveInput,
  onItem: ItemUpdate,
  options: SaveOptions = {},
): Promise<SaveResult> {
  const uploads = options.uploads ?? createLimit(UPLOADS_AT_ONCE);
  const { fields } = input;
  const body = {
    entryDate: fields.entryDate,
    templateId: fields.templateId ?? undefined,
    title: fields.title ?? undefined,
    contentJson: (fields.contentJson ?? null) as Entry['contentJson'],
    tagIds: fields.tagIds,
    soundtrack: fields.soundtrack ?? undefined,
    replyToEntryId: fields.replyToEntryId ?? undefined,
  };
  // A replace sends every field with the version last read (task 4.21: updateBody, shared with Edit).
  let entry = input.saved
    ? await updateEntry(input.saved.id, updateBody(input.saved.version, fields))
    : await createEntry({
        ...body,
        id: input.clientId,
        ...(fields.dateUnknown ? { dateUnknown: true } : {}),
      });

  for (const mediaId of input.removedMediaIds) {
    try {
      await deleteMedia(mediaId);
    } catch (error) {
      if (!(error instanceof ApiProblem && error.kind === 'not-found')) throw error;
    }
  }

  // The server's own list, not the tray, says what the entry holds: a draft restored after a reload, or a photo added
  // on another device, can leave photos the tray doesn't show. PUT …/media/order must name exactly the entry's media
  // (API_CONTRACT §Media), and an entry that still holds photos is never erased as empty (review fix, task 4.6).
  const removed = new Set(input.removedMediaIds);
  const onServer = new Set(entry.media.map((m) => m.id).filter((id) => !removed.has(id)));

  const entryId = entry.id;
  let failed = 0;
  /** One item's place in the order: its media id, or null when it isn't on the server. */
  const send = async (item: TrayItem): Promise<string | null> => {
    if (item.status === 'uploaded' && item.mediaId) {
      return onServer.has(item.mediaId) ? item.mediaId : null;
    }
    const { file } = item;
    if (!file) return null;
    // Waiting until it is prepared and a place is free; the tile says so (task 4.24, F-03 step 4.2).
    onItem(item.key, { status: 'waiting', error: null });
    try {
      const ready = await readyToSend({ ...item, file });
      // Checked as it will be sent (D-17).
      const tooBig = fileProblem(ready.file);
      if (tooBig) {
        failed++;
        onItem(item.key, { status: 'failed', error: tooBig });
        return null;
      }
      const media = await uploads(() => {
        onItem(item.key, { status: 'uploading', error: null });
        // The thumbnail and the screen copy go up with the file they were made from (D-43). A voice note brings the
        // length its recorder measured, so its row can say "0:05" at once (task 4.26).
        return uploadMedia(entryId, ready.file, item.purpose, ready.copies, recordedMs(item));
      });
      onItem(item.key, { status: 'uploaded', mediaId: media.id, error: null });
      return media.id;
    } catch (error) {
      failed++;
      onItem(item.key, { status: 'failed', error: problemMessage(error) });
      return null;
    }
  };
  // Pictures before voice notes whatever order the tray was built in (D-24; task 4.7 review fix). They upload two at
  // a time, and each keeps its place in the tray's order whichever finishes first.
  const sent = await Promise.all(picturesFirst(input.items).map(send));
  const order = sent.filter((id): id is string => id !== null);

  // Photos the tray didn't know of keep their place after the ones it shows.
  for (const id of onServer) if (!order.includes(id)) order.push(id);

  if (order.length > 1) await reorderMedia(entry.id, order);

  const nothingElse = !fields.title && !fields.contentJson && fields.tagIds.length === 0;
  if (order.length === 0 && failed > 0 && nothingElse) {
    await deleteEntry(entry.id);
    return { entry: null, failed };
  }
  // A replace's answer is shown at once on the entry's own page (task 4.21, Edit), but the PUT answered before the
  // media calls, so it still lists the photos as they were. When those calls changed anything, read it again.
  const mediaChanged =
    input.removedMediaIds.length > 0 || order.some((id) => !onServer.has(id)) || order.length > 1;
  if (failed > 0 || (input.saved && mediaChanged)) entry = await getEntry(entry.id);
  return { entry, failed };
}
// └── END ANSWER ▲ ──

import { http, HttpResponse } from 'msw';
import type { Entry, Media } from '../../api/entries';
import type { Tag } from '../../api/tags';
import type { Template } from '../../api/templates';
import { headingsDoc } from '../../lib/templateDoc';
import { weekOf } from '../../lib/time';
import { entry, page, sampleWeeks, week } from './feed';

// A small stand-in for the entry API that capture writes to (task 4.6): it remembers what was created, uploaded and
// ordered, and the feed it serves includes the new entries in their weeks, so a test can save and then look for the
// entry in the feed. The feed keeps the sample's sealed Loot Drop (D-10); Recently deleted and other users' entries
// never reach the client (the backend's own tests prove the server leaves them out).

const at = '2026-11-24T12:47:00Z';

export const sampleTags: Tag[] = [
  { id: 'tag-family', name: 'Family', entryCount: 1 },
  { id: 'tag-trip', name: 'Trip', entryCount: 1 },
];

export const sampleTemplates: Template[] = [
  {
    id: 'template-night',
    name: 'Night out',
    // Task 4.29: rich text whose headings are the prompts.
    contentJson: headingsDoc('Who was there', 'The best bit') as Template['contentJson'],
    createdAt: at,
    updatedAt: at,
  },
];

export interface FakeBackend {
  entries: Map<string, Entry>;
  /** Every request body capture sent, in order, for asserting what was (and wasn't) sent. */
  calls: { method: string; path: string; body: unknown }[];
  tags: Tag[];
  /** Upload numbers (1-based, in the order they arrive) that answer 503 storage-unavailable. */
  failUploads: Set<number>;
  /** When true, POST …/seal answers 503, as if the network or the server failed (F-06). */
  failSeal: boolean;
}

const problem = (status: number, suffix: string, fieldErrors?: Record<string, string>) =>
  HttpResponse.json(
    {
      type: `urn:memoirist:problem:${suffix}`,
      title: 'Problem',
      status,
      detail: 'Server detail that must never be shown.',
      timestamp: at,
      ...(fieldErrors ? { fieldErrors } : {}),
    },
    { status },
  );

/** What each upload's form held, in the order the forms were built (uploads go one at a time). */
/** One part of an upload as the form held it. */
type SentPart = { name: string; type: string; size: number };
const sentForms: (SentPart & {
  purpose: string;
  thumbnail?: SentPart;
  screen?: SentPart;
  durationMs?: string;
})[] = [];
let watching = false;

/** Notes the file and purpose put in each FormData, so the upload handler can see them without reading the body. */
function watchForms() {
  sentForms.length = 0;
  if (watching) return;
  watching = true;
  const append = Object.getOwnPropertyDescriptor(FormData.prototype, 'append')?.value as (
    this: FormData,
    ...args: unknown[]
  ) => void;
  Object.defineProperty(FormData.prototype, 'append', {
    configurable: true,
    writable: true,
    value: function watchedAppend(this: FormData, ...args: [string, string | Blob, string?]) {
      const [key, value, filename] = args;
      if (key === 'file' && value instanceof Blob) {
        sentForms.push({ name: filename ?? '', type: value.type, size: value.size, purpose: '' });
      }
      const last = sentForms.at(-1);
      // The smaller copies of D-43 (task 4.18) come after the file, in the same form.
      if ((key === 'thumbnail' || key === 'screen') && value instanceof Blob && last) {
        last[key] = { name: filename ?? '', type: value.type, size: value.size };
      }
      if (key === 'purpose' && typeof value === 'string' && last) last.purpose = value;
      // A voice note's length (task 4.26), sent as a whole number of milliseconds.
      if (key === 'durationMs' && typeof value === 'string' && last) last.durationMs = value;
      append.apply(this, args);
    },
  });
}

export function fakeBackend() {
  watchForms();
  const state: FakeBackend = {
    entries: new Map(),
    calls: [],
    tags: [...sampleTags],
    failUploads: new Set(),
    failSeal: false,
  };
  let uploads = 0;
  let mediaCount = 0;

  const handlers = [
    http.get('*/api/v1/tags', () => HttpResponse.json(state.tags)),
    http.post('*/api/v1/tags', async ({ request }) => {
      const body = (await request.json()) as { name: string };
      state.calls.push({ method: 'POST', path: '/tags', body });
      const existing = state.tags.find((t) => t.name.toLowerCase() === body.name.toLowerCase());
      if (existing) return HttpResponse.json(existing);
      const tag = { id: `tag-${state.tags.length + 1}`, name: body.name, entryCount: 0 };
      state.tags.push(tag);
      return HttpResponse.json(tag, { status: 201 });
    }),
    http.get('*/api/v1/templates', () => HttpResponse.json(sampleTemplates)),

    http.post('*/api/v1/entries', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      state.calls.push({ method: 'POST', path: '/entries', body });
      const id = body.id as string;
      const replay = state.entries.get(id);
      if (replay) return HttpResponse.json(replay);
      const entryDate = (body.entryDate as string | undefined) ?? '2026-11-24';
      const tagIds = (body.tagIds as string[] | undefined) ?? [];
      // A reply (task 4.16, D-33), checked as the server checks it: one of the user's own Loot Drops that has opened.
      const replyTo = (body.replyToEntryId as string | undefined) ?? null;
      const target = replyTo ? state.entries.get(replyTo) : undefined;
      if (replyTo && !target) return problem(404, 'not-found');
      if (target && (target.isLocked || target.unlockDate === null)) {
        return problem(400, 'validation-failed', {
          replyToEntryId: 'must be one of your Loot Drops that has opened',
        });
      }
      if (target) state.entries.set(target.id, { ...target, replyIds: [...target.replyIds, id] });
      const created = entry(id, entryDate, {
        replyToEntryId: replyTo,
        weeklyLogId: `week-${weekOf(entryDate).start}`,
        title: (body.title as string | undefined) ?? null,
        contentJson: (body.contentJson as Entry['contentJson'] | undefined) ?? null,
        templateId: (body.templateId as string | undefined) ?? null,
        // A photo dump's undated photos (D-34, task 4.13).
        dateUnknown: body.dateUnknown === true,
        tags: state.tags
          .filter((t) => tagIds.includes(t.id))
          .map((t) => ({ id: t.id, name: t.name, source: 'USER' })),
      });
      state.entries.set(id, created);
      return HttpResponse.json(created, { status: 201 });
    }),
    // Before entries/:id, which would otherwise take "opened" for an id (task 4.8).
    http.get('*/api/v1/entries/opened', () => HttpResponse.json([])),
    // Task 4.21: On this day too. Taken for an entry id, it answered 404, and the feed's refetch after a save showed
    // its loading state for a moment, which took the saved entry (and its focus) off the page.
    http.get('*/api/v1/entries/on-this-day', () => HttpResponse.json([])),
    http.post('*/api/v1/entries/:id/seal', async ({ params, request }) => {
      const body = (await request.json()) as { unlockDate: string };
      state.calls.push({ method: 'POST', path: `/entries/${String(params.id)}/seal`, body });
      if (state.failSeal) return problem(503, 'storage-unavailable');
      const found = state.entries.get(params.id as string);
      if (!found) return problem(404, 'not-found');
      // As the server's EntryMapper does: nothing private comes back while it is sealed (D-10).
      const sealed = {
        ...entry(found.id, found.entryDate, { weeklyLogId: found.weeklyLogId }),
        unlockDate: body.unlockDate,
        isLocked: true,
        version: found.version + 1,
      };
      state.entries.set(found.id, sealed);
      return HttpResponse.json(sealed);
    }),
    http.get('*/api/v1/entries/:id', ({ params }) => {
      const found = state.entries.get(params.id as string);
      return found ? HttpResponse.json(found) : problem(404, 'not-found');
    }),
    http.put('*/api/v1/entries/:id', async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      state.calls.push({ method: 'PUT', path: `/entries/${String(params.id)}`, body });
      const found = state.entries.get(params.id as string);
      if (!found) return problem(404, 'not-found');
      if (body.version !== found.version) return problem(409, 'entry-stale');
      const entryDate = body.entryDate as string;
      const tagIds = (body.tagIds as string[] | undefined) ?? [];
      // A full replace, as the API does it (D-26, task 4.21): every field the body leaves out is cleared.
      const updated = {
        ...found,
        title: (body.title as string | undefined) ?? null,
        contentJson: (body.contentJson as Entry['contentJson'] | undefined) ?? null,
        templateId: (body.templateId as string | undefined) ?? null,
        soundtrack: (body.soundtrack as string | undefined) ?? null,
        replyToEntryId: (body.replyToEntryId as string | undefined) ?? null,
        tags: state.tags
          .filter((t) => tagIds.includes(t.id))
          .map((t) => ({ id: t.id, name: t.name, source: 'USER' })),
        entryDate,
        // As the server does (D-34): a new date clears date unknown and moves the entry to that date's week.
        dateUnknown: entryDate === found.entryDate ? found.dateUnknown : false,
        weeklyLogId: `week-${weekOf(entryDate).start}`,
        version: found.version + 1,
      };
      state.entries.set(found.id, updated);
      return HttpResponse.json(updated);
    }),
    // DELETE /media/{id} (task 4.21's edit removes a saved photo): the photo leaves its entry and the rest move up.
    http.delete('*/api/v1/media/:id', ({ params }) => {
      state.calls.push({ method: 'DELETE', path: `/media/${String(params.id)}`, body: null });
      for (const held of state.entries.values()) {
        if (!held.media.some((m) => m.id === params.id)) continue;
        const media = held.media
          .filter((m) => m.id !== params.id)
          .map((m, displayOrder) => ({ ...m, displayOrder }));
        state.entries.set(held.id, { ...held, media });
        return new HttpResponse(null, { status: 204 });
      }
      return problem(404, 'not-found');
    }),
    http.delete('*/api/v1/entries/:id', ({ params }) => {
      state.calls.push({ method: 'DELETE', path: `/entries/${String(params.id)}`, body: null });
      state.entries.delete(params.id as string);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post('*/api/v1/entries/:id/media', ({ params }) => {
      // The multipart body isn't read here: under jsdom, reading a body that holds a file fails ("Premature close",
      // Vitest's bridge from jsdom's Blob to Node's). The form capture built is read from watchForms() instead.
      const file = sentForms.shift() ?? { name: '', type: '', size: 0, purpose: '' };
      const { purpose, thumbnail, screen, durationMs } = file;
      state.calls.push({
        method: 'POST',
        path: `/entries/${String(params.id)}/media`,
        body: {
          purpose,
          name: file.name,
          type: file.type,
          ...(thumbnail ? { thumbnail } : {}),
          ...(screen ? { screen } : {}),
          ...(durationMs !== undefined ? { durationMs } : {}),
        },
      });
      uploads++;
      if (state.failUploads.has(uploads)) return problem(503, 'storage-unavailable');
      const found = state.entries.get(params.id as string);
      if (!found) return problem(404, 'not-found');
      mediaCount++;
      const media: Media = {
        id: `media-new-${mediaCount}`,
        entryId: found.id,
        fileUrl: `http://localhost:8333/memoirist/new-${mediaCount}.png?X-Amz-Signature=test`,
        mediaType: file.type,
        purpose,
        displayOrder: found.media.length,
        fileSizeBytes: file.size,
        uploadedAt: at,
        width: 960,
        height: 640,
        // As the server answers (D-43): a URL for each copy that was sent, null for one that wasn't.
        thumbnailUrl: thumbnail
          ? `http://localhost:8333/memoirist/new-${mediaCount}-thumbnail.jpg?X-Amz-Signature=test`
          : null,
        screenUrl: screen
          ? `http://localhost:8333/memoirist/new-${mediaCount}-screen.jpg?X-Amz-Signature=test`
          : null,
        // As the server stores it (task 4.26): the length sent, or null.
        durationMs: durationMs === undefined ? null : Number(durationMs),
      };
      state.entries.set(found.id, { ...found, media: [...found.media, media] });
      return HttpResponse.json(media, { status: 201 });
    }),
    http.put('*/api/v1/entries/:id/media/order', async ({ params, request }) => {
      const body = (await request.json()) as { mediaIds: string[] };
      state.calls.push({ method: 'PUT', path: `/entries/${String(params.id)}/media/order`, body });
      const found = state.entries.get(params.id as string);
      if (!found) return problem(404, 'not-found');
      // As the API does (API_CONTRACT §Media): the order names exactly the entry's media, each once, or it is a 400.
      const held = found.media.map((m) => m.id);
      const exact =
        body.mediaIds.length === held.length &&
        new Set(body.mediaIds).size === held.length &&
        body.mediaIds.every((id) => held.includes(id));
      if (!exact) return problem(400, 'validation-failed', { mediaIds: 'must list every media' });
      const media = body.mediaIds.map((id, displayOrder) => ({
        ...(found.media.find((m) => m.id === id) as Media),
        displayOrder,
      }));
      state.entries.set(found.id, { ...found, media });
      return HttpResponse.json(media);
    }),

    // The sample feed with every created entry added to its week (a new week when it has none).
    http.get('*/api/v1/feed', () => {
      const weeks = sampleWeeks.map((w) => ({ ...w, entries: [...w.entries] }));
      for (const created of state.entries.values()) {
        const { start, end } = weekOf(created.entryDate);
        const home = weeks.find((w) => w.startDate === start);
        if (home) home.entries.push({ ...created, weeklyLogId: home.id });
        else weeks.push(week(created.weeklyLogId, start, end, [], [created]));
      }
      weeks.sort((a, b) => b.startDate.localeCompare(a.startDate));
      return HttpResponse.json(page(weeks));
    }),
  ];

  return { state, handlers, problem };
}

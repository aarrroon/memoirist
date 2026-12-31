import { describe, expect, test } from 'vitest';
import type { Entry, EntryUpdate } from '../../api/entries';
import { doc, entry, photo } from '../../test/msw/feed';
import { editValues, updateBody } from './editEntry';
import type { EntryFields } from './saveEntry';

// Edit's two conversions (task 4.21, F-09): the server's Entry into capture's form, and the form back into a
// PUT /entries/{id}. PUT is a full replace (D-26): the server clears every field the body leaves out. `replace` below
// does what the API does with a body, so each test can show what a save would leave behind.

/** What PUT /entries/{id} stores (API_CONTRACT §Entries): every replaced field from the body, or null when left out. */
function replace(stored: Entry, body: EntryUpdate): Entry {
  return {
    ...stored,
    entryDate: body.entryDate,
    templateId: body.templateId ?? null,
    title: body.title ?? null,
    contentJson: body.contentJson ?? null,
    tags: stored.tags.filter((t) => body.tagIds.includes(t.id)),
    soundtrack: body.soundtrack ?? null,
    replyToEntryId: body.replyToEntryId ?? null,
    version: stored.version + 1,
  };
}

/** The form's values as capture's Save sends them: a blank title is no title (CaptureForm). */
function fieldsOf(values: ReturnType<typeof editValues>): EntryFields {
  return {
    entryDate: values.entryDate,
    templateId: values.templateId,
    title: values.title.trim() === '' ? null : values.title.trim(),
    contentJson: values.content,
    tagIds: values.tagIds,
    soundtrack: values.soundtrack,
    replyToEntryId: values.replyToEntryId,
  };
}

const full = entry('entry-full', '2026-11-17', {
  title: 'Sunday reset',
  contentJson: doc('Long walk, early night.'),
  templateId: 'template-night',
  tags: [
    { id: 'tag-family', name: 'Family', source: 'USER' },
    { id: 'tag-trip', name: 'Trip', source: 'USER' },
  ],
  soundtrack: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
  replyToEntryId: 'entry-opened',
  dateUnknown: true,
  version: 7,
  media: [photo('media-1', 'entry-full')],
});

describe('editValues', () => {
  test('gives the form every field a PUT replaces, in the shapes its controls use', () => {
    expect(editValues(full)).toEqual({
      entryDate: '2026-11-17',
      templateId: 'template-night',
      title: 'Sunday reset',
      content: full.contentJson,
      tagIds: ['tag-family', 'tag-trip'],
      soundtrack: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
      replyToEntryId: 'entry-opened',
    });
  });

  test('an entry with no title or caption starts with an empty title field and no document', () => {
    const values = editValues(entry('entry-photo', '2026-11-17'));
    expect(values.title).toBe('');
    expect(values.content).toBeNull();
    expect(values.tagIds).toEqual([]);
  });
});

describe('updateBody', () => {
  test('sends the version read and every field PUT replaces, and never dateUnknown (D-34)', () => {
    const body = updateBody(full.version, { ...fieldsOf(editValues(full)), dateUnknown: true });
    expect(body).toEqual({
      version: 7,
      entryDate: '2026-11-17',
      templateId: 'template-night',
      title: 'Sunday reset',
      contentJson: full.contentJson,
      tagIds: ['tag-family', 'tag-trip'],
      soundtrack: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
      replyToEntryId: 'entry-opened',
    });
    expect(body).not.toHaveProperty('dateUnknown');
  });

  test('an entry saved with nothing changed comes back exactly as it was', () => {
    const saved = replace(full, updateBody(full.version, fieldsOf(editValues(full))));
    expect({ ...saved, version: full.version }).toEqual(full);
  });

  test('a changed caption is saved, and the soundtrack, the reply, the template and the tags stay', () => {
    const values = { ...editValues(full), content: doc('Long walk, early night. Slept well.') };
    const saved = replace(full, updateBody(full.version, fieldsOf(values)));
    expect(saved.contentJson).toEqual(doc('Long walk, early night. Slept well.'));
    expect(saved.soundtrack).toBe(full.soundtrack);
    expect(saved.replyToEntryId).toBe('entry-opened');
    expect(saved.templateId).toBe('template-night');
    expect(saved.tags).toEqual(full.tags);
  });

  test('a field left out of the body would be cleared: why every field goes every time (D-26)', () => {
    const body = updateBody(full.version, fieldsOf(editValues(full)));
    // A body built by hand from only what the user changed, as a PATCH would be, loses the rest.
    const partial: EntryUpdate = { ...body };
    delete partial.soundtrack;
    delete partial.replyToEntryId;
    const saved = replace(full, { ...partial, title: 'Sunday reset, again' });
    expect(saved.title).toBe('Sunday reset, again');
    expect(saved.soundtrack).toBeNull();
    expect(saved.replyToEntryId).toBeNull();
  });

  test('a field the user emptied is sent as left out, which the server reads as cleared', () => {
    const values = { ...editValues(full), title: '   ', soundtrack: null, templateId: null };
    const body = updateBody(full.version, fieldsOf(values));
    expect(body.title).toBeUndefined();
    expect(body.soundtrack).toBeUndefined();
    expect(body.templateId).toBeUndefined();
    const saved = replace(full, body);
    expect(saved.title).toBeNull();
    expect(saved.soundtrack).toBeNull();
    expect(saved.replyToEntryId).toBe('entry-opened');
  });
});

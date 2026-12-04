import type { JSONContent } from '@tiptap/react';
import type { Entry, EntryUpdate } from '../../api/entries';
import type { IsoDate } from '../../lib/time';
import type { EntryFields } from './saveEntry';

// Edit (task 4.21, F-09): a saved entry goes into capture's form, and comes back out as a PUT /entries/{id}. A PUT is
// a full replace (D-26, API_CONTRACT §Entries): a field the body leaves out is cleared, so every field the entry holds
// goes back every time, with the version it was read at (D-23, G-06). These two functions are the whole contract
// between the server's Entry and the form: CaptureForm starts from editValues, and saveEntry's PUT is updateBody.

/** What the capture form holds for an entry it edits: its own fields, in the shapes the form's controls use. */
export interface EditValues {
  entryDate: IsoDate;
  templateId: string | null;
  /** The title field's text: '' for an entry with no title (D-24). */
  title: string;
  /** The editor's TipTap document (D-05), or null for an entry with no caption. */
  content: JSONContent | null;
  tagIds: string[];
  soundtrack: string | null;
  replyToEntryId: string | null;
}

// TODO(human) PRACTICE: Write editValues(entry) and updateBody(version, fields). editValues turns the server's Entry
// into the form's values: a missing title is '' (the field's empty text), the tags become their ids, and every other
// field the PUT replaces is copied as it is. updateBody turns the form's fields back into the PUT's body: the version
// last read, and every field PUT replaces, with a null left out of the JSON (the generated request type has no null,
// and a field left out of a full replace is read as null). It never sends `dateUnknown`: the server clears that mark
// when the date changes, and a client never sends it on a PUT (D-34).
// Hint: list the fields of EntryUpdateRequest in src/api/schema.d.ts and check each one is set. Which ones would a
// PUT clear if you forgot them? editEntry.test.ts has a fake full replace that shows it (D-26). `?? undefined` turns
// null into "left out"; contentJson is the one field whose type allows null.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function editValues(entry: Entry): EditValues {
  return {
    entryDate: entry.entryDate,
    templateId: entry.templateId,
    title: entry.title ?? '',
    content: entry.contentJson ?? null,
    tagIds: entry.tags.map((tag) => tag.id),
    soundtrack: entry.soundtrack,
    replyToEntryId: entry.replyToEntryId,
  };
}

export function updateBody(version: number, fields: EntryFields): EntryUpdate {
  return {
    version,
    entryDate: fields.entryDate,
    templateId: fields.templateId ?? undefined,
    title: fields.title ?? undefined,
    contentJson: (fields.contentJson ?? null) as EntryUpdate['contentJson'],
    tagIds: fields.tagIds,
    soundtrack: fields.soundtrack ?? undefined,
    replyToEntryId: fields.replyToEntryId ?? undefined,
  };
}
// └── END ANSWER ▲ ──

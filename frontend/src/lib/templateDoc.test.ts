import type { JSONContent } from '@tiptap/react';
import { describe, expect, test } from 'vitest';
import {
  captionForSave,
  headingsDoc,
  insertTemplate,
  isBlankDoc,
  promptsOf,
  removeEmptyPrompts,
  templateForSave,
  templateSummary,
} from './templateDoc';

// Templates in the editor (D-06, D-23, task 4.29): a template's rich text goes in above the text, and the prompts
// left empty come out on save.

const p = (text?: string): JSONContent =>
  text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' };
const h = (text: string, level = 2): JSONContent => ({
  type: 'heading',
  attrs: { level },
  content: [{ type: 'text', text }],
});
const doc = (...content: JSONContent[]): JSONContent => ({ type: 'doc', content });
const list = (...items: string[]): JSONContent => ({
  type: 'bulletList',
  content: items.map((item) => ({ type: 'listItem', content: [p(item)] })),
});
const bold = (text: string): JSONContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text, marks: [{ type: 'bold' }] }],
});
const prompts = ['Who was there', 'The best bit'];
const night = doc(h('Who was there'), h('The best bit'));

describe('insertTemplate', () => {
  test('puts each heading in with a line to write on, into an empty editor', () => {
    expect(insertTemplate(doc(p()), night)).toEqual(
      doc(h('Who was there'), p(), h('The best bit'), p()),
    );
    expect(insertTemplate(null, night)).toEqual(
      doc(h('Who was there'), p(), h('The best bit'), p()),
    );
  });

  test('puts the template above text already written (G-07)', () => {
    expect(insertTemplate(doc(p('Dumplings on Lygon.')), night)).toEqual(
      doc(h('Who was there'), p(), h('The best bit'), p(), p('Dumplings on Lygon.')),
    );
  });

  test('keeps the template as written: a list, bold words and the lines between', () => {
    const packing = doc(
      h('Packing'),
      list('Boots', 'Thermos'),
      bold('Leave by 7'),
      h('Tomorrow'),
      p(),
    );
    expect(insertTemplate(doc(p()), packing)).toEqual(
      doc(h('Packing'), list('Boots', 'Thermos'), bold('Leave by 7'), h('Tomorrow'), p()),
    );
  });

  test('a template with no words leaves an empty editor writable', () => {
    expect(insertTemplate(doc(p()), doc(p()))).toEqual(doc(p()));
    expect(insertTemplate(null, { type: 'doc', content: [] })).toEqual(doc(p()));
    // Not a document at all (the generated type is only "an object"): nothing is inserted.
    expect(insertTemplate(doc(p('Kept')), ['Who was there'])).toEqual(doc(p('Kept')));
  });

  test('never changes the cached template it was given', () => {
    const cached = doc(h('Who was there'));
    const before = JSON.stringify(cached);
    insertTemplate(doc(p('Mine')), cached);
    expect(JSON.stringify(cached)).toBe(before);
  });
});

describe('promptsOf and templateSummary', () => {
  test('the prompts are the words of every heading, in order, at any level', () => {
    expect(promptsOf(doc(h('Where?', 1), p('Notes'), h('  Food  ', 3), h(' ')))).toEqual([
      'Where?',
      'Food',
    ]);
    expect(promptsOf(null)).toEqual([]);
  });

  test('a row shows the prompts, or the first words when there are none, or nothing', () => {
    expect(templateSummary(night)).toBe('Who was there · The best bit');
    expect(templateSummary(doc(p('Dear future me,'), list('One thing')))).toBe(
      'Dear future me, One thing',
    );
    expect(templateSummary(doc(p()))).toBe('');
  });
});

describe('templateForSave', () => {
  test('drops headings with no words and blank lines at the end', () => {
    expect(templateForSave(doc(h(''), h('Best moment'), p(), h('  '), p()))).toEqual(
      doc(h('Best moment')),
    );
  });

  test('an editor with nothing in it is saved as the empty document', () => {
    expect(templateForSave(doc({ type: 'heading', attrs: { level: 2 } }))).toEqual(doc(p()));
    expect(templateForSave(doc())).toEqual(doc(p()));
  });

  test('the starters are one heading per prompt', () => {
    expect(headingsDoc('A', 'B')).toEqual(doc(h('A'), h('B')));
    expect(headingsDoc()).toEqual(doc(p()));
  });
});

describe('removeEmptyPrompts', () => {
  test('drops a prompt with nothing under it and keeps an answered one', () => {
    const written = doc(h('Who was there'), p('Mei and Jonno'), h('The best bit'), p(), p());
    expect(removeEmptyPrompts(written, prompts)).toEqual(
      doc(h('Who was there'), p('Mei and Jonno')),
    );
  });

  test('drops a prompt followed straight by the next heading', () => {
    const written = doc(h('Who was there'), h('The best bit'), p('The thermos photo'));
    expect(removeEmptyPrompts(written, prompts)).toEqual(
      doc(h('The best bit'), p('The thermos photo')),
    );
  });

  test('keeps a heading the user wrote themselves, even with nothing under it', () => {
    const written = doc(p('Intro'), h('My own heading'));
    expect(removeEmptyPrompts(written, prompts)).toEqual(written);
  });

  test('counts a list under a prompt as an answer', () => {
    const written = doc(h('The best bit'), list('Agreeing to go back'));
    expect(removeEmptyPrompts(written, prompts)).toEqual(written);
  });
});

describe('captionForSave', () => {
  test('is null when only empty prompts are left, so an empty template prompt is never saved', () => {
    expect(
      captionForSave(doc(h('Who was there'), p(), h('The best bit'), p()), prompts),
    ).toBeNull();
  });

  test('is null for an untouched editor and for no document at all', () => {
    expect(captionForSave(doc(p()), [])).toBeNull();
    expect(captionForSave(null, prompts)).toBeNull();
  });

  test('keeps writing that has no template', () => {
    expect(captionForSave(doc(p('Quiet day.')), [])).toEqual(doc(p('Quiet day.')));
  });

  test('a rich template answered in part keeps its list and drops the skipped prompt', () => {
    const template = doc(h('Packing'), list('Boots'), h('Tomorrow'));
    const written = insertTemplate(doc(p()), template);
    expect(captionForSave(written, promptsOf(template))).toEqual(doc(h('Packing'), list('Boots')));
  });
});

test('isBlankDoc sees spaces as blank and a horizontal rule as something', () => {
  expect(isBlankDoc(doc(p('   ')))).toBe(true);
  expect(isBlankDoc(doc({ type: 'horizontalRule' }))).toBe(false);
});

import { afterEach, describe, expect, test } from 'vitest';
import { clearDraft, readDraft, storedDraftClientId, writeDraft, type Draft } from './draft';

// The draft in local storage (D-23): it comes back after a reload, and anything that isn't a draft is ignored.

const draft: Draft = {
  kind: 'entry',
  clientId: '7f6c2a3e-9f61-4f4e-9a52-1e0c3c0b8d11',
  entryId: null,
  entryVersion: null,
  entryDate: '2026-11-20',
  templateId: 'template-night',
  prompts: ['Who was there'],
  title: 'Dumplings',
  content: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Lygon' }] }],
  },
  tagIds: ['tag-family'],
  savedAt: '2026-11-24T08:41:00.000Z',
};

afterEach(() => localStorage.clear());

describe('the capture draft', () => {
  test('is read back as it was written, and is gone once cleared', () => {
    writeDraft(draft);
    expect(readDraft()).toEqual(draft);
    clearDraft();
    expect(readDraft()).toBeNull();
  });

  test('is ignored when it is not JSON, or not a draft this app understands', () => {
    localStorage.setItem('memoirist.capture-draft', '{not json');
    expect(readDraft()).toBeNull();
    localStorage.setItem('memoirist.capture-draft', JSON.stringify({ ...draft, kind: 'video' }));
    expect(readDraft()).toBeNull();
    localStorage.setItem(
      'memoirist.capture-draft',
      JSON.stringify({ ...draft, entryDate: '24/11/2026' }),
    );
    expect(readDraft()).toBeNull();
    localStorage.setItem(
      'memoirist.capture-draft',
      JSON.stringify({ ...draft, content: { type: 'html', html: '<img onerror=alert(1)>' } }),
    );
    expect(readDraft()).toBeNull();
  });

  test('keeps the prompts of several large templates (more than 20)', () => {
    const many = { ...draft, prompts: Array.from({ length: 45 }, (_, i) => `Prompt ${i + 1}`) };
    writeDraft(many);
    expect(readDraft()).toEqual(many);
  });

  test('keeps a prompt longer than 200 characters, now that a template heading has no limit (task 4.29)', () => {
    const long = { ...draft, prompts: ['Why '.repeat(80).trim()] };
    writeDraft(long);
    expect(readDraft()).toEqual(long);
  });

  test('drops keys it doesn’t know', () => {
    localStorage.setItem(
      'memoirist.capture-draft',
      JSON.stringify({ ...draft, userId: 'someone-else' }),
    );
    expect(readDraft()).toEqual(draft);
  });

  test('gives just the stored client id to a save, or null when there is none to read (task 4.24 review)', () => {
    expect(storedDraftClientId()).toBeNull();
    writeDraft(draft);
    expect(storedDraftClientId()).toBe(draft.clientId);
    localStorage.setItem('memoirist.capture-draft', '{not json');
    expect(storedDraftClientId()).toBeNull();
    localStorage.setItem('memoirist.capture-draft', JSON.stringify({ clientId: 42 }));
    expect(storedDraftClientId()).toBeNull();
  });
});

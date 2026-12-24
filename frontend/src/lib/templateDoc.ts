import type { JSONContent } from '@tiptap/react';

// Templates in the editor (D-06, D-23). Since task 4.29 a template is rich text: a small TipTap document whose
// headings are its prompts, with lists, bold and links if the user wrote them. Choosing one puts that document in
// above what is already written; saving drops the prompts the user skipped, so an unanswered "What triggered the
// spiral?" never reaches the entry. Everything here works on TipTap's JSON (D-05), the same document the server
// stores for an entry and for a template.

/** The heading level prompts use, and the toolbar's H button (the server allows 1 to 3, D-05). */
export const PROMPT_LEVEL = 2;

const textOf = (node: JSONContent): string =>
  (node.text ?? '') + (node.content ?? []).map(textOf).join('');

const isBlankParagraph = (node: JSONContent) =>
  node.type === 'paragraph' && textOf(node).trim() === '';

/** The document an empty editor holds: one empty paragraph. A template with no words is saved as this. */
export const emptyDoc = (): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph' }] });

/** One prompt as the editor writes it: a level-2 heading (what V5 made of each old prompt, task 4.29). */
export const promptHeading = (prompt: string): JSONContent => ({
  type: 'heading',
  attrs: { level: PROMPT_LEVEL },
  content: [{ type: 'text', text: prompt }],
});

/** A template document of one heading per prompt: how the starter gallery is written (D-06). */
export const headingsDoc = (...prompts: string[]): JSONContent =>
  prompts.length === 0 ? emptyDoc() : { type: 'doc', content: prompts.map(promptHeading) };

/**
 * The blocks of a template's document, or none when `value` isn't a document. It comes from the server, whose
 * generated type says only "an object" (TipTapDocument), and the server has already checked every node and mark
 * against an entry's allow-list (D-05), so only the outer shape is checked here.
 */
function blocksOf(value: unknown): JSONContent[] {
  if (typeof value !== 'object' || value === null) return [];
  const doc = value as JSONContent;
  return doc.type === 'doc' && Array.isArray(doc.content) ? doc.content : [];
}

/**
 * A template's prompts: the words of each of its headings, in order. The Templates screen lists them, and capture
 * keeps them so the ones left unanswered can be removed on save (D-06).
 */
export function promptsOf(template: unknown): string[] {
  return blocksOf(template)
    .filter((node) => node.type === 'heading')
    .map((node) => textOf(node).trim())
    .filter((words) => words.length > 0);
}

// TODO(human) PRACTICE: Write insertTemplate(doc, template): the editor's document with the template's blocks put in
//   above everything already written (G-07, D-23). Blank paragraphs the user hasn't typed in go; the template's own
//   blank lines at its end go too. Every heading that has no block of its own under it (the next block is another
//   heading, or there is none) gets one empty paragraph after it, so each prompt has a line to write on. A template
//   with no words leaves the editor writable: never return a document with no blocks.
// Hint: build new arrays, never change `doc` or the template (the template is TanStack Query's cached object, shared
//   with every screen that shows it). flatMap returns one or two blocks per block; `at(-1)` reads the last one.
//   Run src/lib/templateDoc.test.ts: a template of two bare headings, one with a list, and an empty one.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function insertTemplate(doc: JSONContent | null, template: unknown): JSONContent {
  const existing = (doc?.content ?? []).filter((node) => !isBlankParagraph(node));
  const blocks = [...blocksOf(template)];
  while (blocks.length > 0 && isBlankParagraph(blocks.at(-1) as JSONContent)) blocks.pop();
  const inserted = blocks.flatMap<JSONContent>((node, i) => {
    const next = blocks[i + 1];
    const needsALine = node.type === 'heading' && (next === undefined || next.type === 'heading');
    return needsALine ? [node, { type: 'paragraph' }] : [node];
  });
  const content = [...inserted, ...existing];
  return content.length === 0 ? emptyDoc() : { type: 'doc', content };
}
// └── END ANSWER ▲ ──

/**
 * What the template form sends as `contentJson` (task 4.29): the editor's document without headings that hold no
 * words (a prompt of nothing) and without blank lines at the end, or the empty document when nothing is left.
 */
export function templateForSave(doc: JSONContent): JSONContent {
  const kept = (doc.content ?? []).filter(
    (node) => !(node.type === 'heading' && textOf(node).trim() === ''),
  );
  while (kept.length > 0 && isBlankParagraph(kept.at(-1) as JSONContent)) kept.pop();
  return kept.length === 0 ? emptyDoc() : { type: 'doc', content: kept };
}

/**
 * A short line for a template's row: its prompts joined by a middle dot, or the start of its words when it has no
 * headings, or nothing when it holds no words.
 */
export function templateSummary(template: unknown): string {
  const prompts = promptsOf(template);
  if (prompts.length > 0) return prompts.join(' · ');
  return blocksOf(template)
    .map((node) => textOf(node).trim())
    .filter((words) => words.length > 0)
    .join(' ');
}

/**
 * Removes every template prompt the user left unanswered: a heading whose text is one of `prompts` and that is
 * followed only by blank paragraphs until the next heading or the end. A heading the user wrote themselves, or a
 * prompt with an answer under it (words, a list, a quote), stays. Blank paragraphs at the end are dropped too.
 */
export function removeEmptyPrompts(doc: JSONContent, prompts: string[]): JSONContent {
  const nodes = doc.content ?? [];
  const promptSet = new Set(prompts.map((p) => p.trim()));
  const kept: JSONContent[] = [];
  let skipUntil = 0;

  const blankAt = (at: number) => {
    const node = nodes[at];
    return node !== undefined && isBlankParagraph(node);
  };

  nodes.forEach((node, i) => {
    if (skipUntil > i) return;
    if (node.type === 'heading' && promptSet.has(textOf(node).trim())) {
      let end = i + 1;
      while (blankAt(end)) end++;
      const next = nodes[end];
      const answered = next !== undefined && next.type !== 'heading';
      if (!answered) {
        skipUntil = end; // drop the prompt and its blank paragraphs
        return;
      }
    }
    kept.push(node);
  });
  while (kept.length > 0 && isBlankParagraph(kept[kept.length - 1] as JSONContent)) kept.pop();
  return { ...doc, content: kept };
}

/** True when the document holds no words: blank paragraphs, or nothing at all. Such a caption is sent as null. */
export function isBlankDoc(doc: JSONContent | null | undefined): boolean {
  if (!doc) return true;
  return textOf(doc).trim() === '' && !(doc.content ?? []).some((n) => n.type === 'horizontalRule');
}

/**
 * What capture sends as `contentJson`: the editor's document with skipped prompts removed (D-06), or null when no
 * words are left, so a photo-only entry has no caption (D-05).
 */
export function captionForSave(doc: JSONContent | null, prompts: string[]): JSONContent | null {
  if (!doc) return null;
  const cleaned = removeEmptyPrompts(doc, prompts);
  return isBlankDoc(cleaned) ? null : cleaned;
}

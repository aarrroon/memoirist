// The feed's first JavaScript (design.md §6, D-44, task 4.19): every script a first visit to the Journal loads before
// it can draw, gzipped and summed, must stay at 200 kB or less. Run after `npm run build`: `npm run budget`. CI runs it
// after its build step, so the budget can't creep up unseen.
//
// What counts is what index.html makes the browser fetch at once: its entry module (<script type="module" src>) and
// every chunk it preloads (<link rel="modulepreload">), which are the chunks the entry imports statically. Vite's own
// report lists the entry chunk alone; task 4.12 summed that and missed 27 kB of preloaded chunks (REVIEW.md #12). A
// lazy screen's chunk, or capture's, isn't counted: the feed never waits for it.
//
// Sizes are Node's gzip at its default level, and a kB is 1000 bytes, as in Vite's report. Vite 8 compresses with
// another library and prints about 1% more for the same file (196.81 kB against 194.93 kB before this task), so the
// two numbers are close but not equal. The phone may get Brotli, which is smaller still; the budget is a ceiling.
//
// It runs in Node 22.18+ or 24 as it is (Node strips the types); tsconfig.node.json type-checks it.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

/** 200 kB gzip (design.md §6): the limit the feed's first JavaScript must stay within. */
export const LIMIT = 200_000;

export interface Chunk {
  /** The path index.html names, without its leading slash: `assets/index-DReqShWH.js`. */
  file: string;
  /** Its size gzipped, in bytes. */
  gzip: number;
}

// TODO(human) PRACTICE: Write firstLoadScripts(html): the scripts index.html makes the browser fetch before the feed
// can draw, in the order the page names them, each once. That is the src of every <script type="module"> and the
// href of every <link rel="modulepreload">. A stylesheet, an inline script with no src, a plain <link rel="preload">
// of a font and a script that isn't a module are not first-load JavaScript.
// Hint: Vite writes each tag on one line with double-quoted attributes, so a regular expression over the tags is
//       enough here (a real HTML parser would be the answer for HTML you don't control). Look at the whole tag
//       before reading its src or href: a <link href> of a stylesheet must not slip in. The tests in budget.test.ts
//       say what must come out.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function firstLoadScripts(html: string): string[] {
  const files: string[] = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    const entry = tag.startsWith('<script') && /\btype="module"/.test(tag);
    const preload = tag.startsWith('<link') && /\brel="modulepreload"/.test(tag);
    if (!entry && !preload) continue;
    const url = /\b(?:src|href)="([^"]+)"/.exec(tag)?.[1];
    if (url && !files.includes(url)) files.push(url);
  }
  return files;
}
// └── END ANSWER ▲ ──

/** Gzips each first-load script of the build in `dist`. */
export function measure(dist: string): Chunk[] {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  return firstLoadScripts(html).map((url) => {
    const file = url.replace(/^\//, '');
    return { file, gzip: gzipSync(readFileSync(join(dist, file))).length };
  });
}

const kB = (bytes: number) => `${(bytes / 1000).toFixed(2)} kB`;

/** What to print, and whether the build is within `limit`. An empty list fails: the build's index.html changed. */
export function report(chunks: readonly Chunk[], limit = LIMIT): { ok: boolean; lines: string[] } {
  const total = chunks.reduce((sum, chunk) => sum + chunk.gzip, 0);
  const ok = chunks.length > 0 && total <= limit;
  const width = Math.max(...chunks.map((chunk) => kB(chunk.gzip).length), kB(total).length);
  return {
    ok,
    lines: [
      'The feed’s first JavaScript: the entry and every chunk index.html preloads, gzipped',
      ...chunks.map(
        (chunk, index) =>
          `  ${kB(chunk.gzip).padStart(width)}  ${chunk.file}${index === 0 ? ' (entry)' : ''}`,
      ),
      `  ${kB(total).padStart(width)}  total, of ${kB(limit)} (${
        ok
          ? `${kB(limit - total)} left`
          : chunks.length === 0
            ? 'no scripts found'
            : `${kB(total - limit)} over`
      })`,
      ok ? 'PASS' : 'FAIL: over the budget in design.md §6 (D-44). Load more of the feed lazily.',
    ],
  };
}

function main(): number {
  const dist = resolve(import.meta.dirname, '..', 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('No dist/index.html: run `npm run build` first.');
    return 1;
  }
  const { ok, lines } = report(measure(dist));
  (ok ? console.log : console.error)(lines.join('\n'));
  return ok ? 0 : 1;
}

// Run as a script (`node scripts/budget.ts`), not when the tests import it.
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) process.exitCode = main();

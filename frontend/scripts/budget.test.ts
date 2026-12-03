import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, test } from 'vitest';
import { firstLoadScripts, LIMIT, measure, report } from './budget.ts';

// The budget script (task 4.19). It reads only the build's index.html and the files it names, so a small made-up
// build is enough to prove what it counts.

/** An index.html like Vite's: an inline theme script, a font preload, the entry, three preloads, the stylesheet. */
const html = `<!doctype html>
<html lang="en-AU">
  <head>
    <link rel="preload" href="/fonts/instrument-sans-latin.woff2" as="font" type="font/woff2" crossorigin />
    <script>
      document.documentElement.dataset.theme = 'light';
    </script>
    <script type="module" crossorigin src="/assets/index-AAA.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/runtime-BBB.js">
    <link rel="modulepreload" crossorigin href="/assets/react-CCC.js">
    <link rel="modulepreload" crossorigin href="/assets/runtime-BBB.js">
    <link rel="stylesheet" crossorigin href="/assets/index-DDD.css">
    <script src="/legacy.js"></script>
  </head>
  <body><div id="root"></div></body>
</html>`;

describe('firstLoadScripts', () => {
  test('is the entry module, then every preloaded module, each once, in page order', () => {
    expect(firstLoadScripts(html)).toEqual([
      '/assets/index-AAA.js',
      '/assets/runtime-BBB.js',
      '/assets/react-CCC.js',
    ]);
  });

  test('leaves out the stylesheet, the font, inline scripts and scripts that aren’t modules', () => {
    const found = firstLoadScripts(html).join(' ');
    expect(found).not.toMatch(/\.css|\.woff2|legacy/);
  });

  test('finds nothing in a page with no module scripts', () => {
    expect(
      firstLoadScripts('<html><head><link rel="stylesheet" href="/a.css"></head></html>'),
    ).toEqual([]);
  });
});

describe('measure and report', () => {
  let dist = '';
  afterEach(() => rmSync(dist, { recursive: true, force: true }));

  function build(files: Record<string, string>) {
    dist = mkdtempSync(join(tmpdir(), 'memoirist-budget-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), html);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dist, name), text);
  }

  test('gzips each first-load script and leaves the lazy chunks out', () => {
    const files = {
      'assets/index-AAA.js': 'console.log("feed");'.repeat(50),
      'assets/runtime-BBB.js': 'export const runtime = 1;',
      'assets/react-CCC.js': 'export const react = 2;'.repeat(10),
      'assets/CaptureView-EEE.js': 'x'.repeat(100_000),
    };
    build(files);
    const chunks = measure(dist);
    expect(chunks).toEqual([
      { file: 'assets/index-AAA.js', gzip: gzipSync(files['assets/index-AAA.js']).length },
      { file: 'assets/runtime-BBB.js', gzip: gzipSync(files['assets/runtime-BBB.js']).length },
      { file: 'assets/react-CCC.js', gzip: gzipSync(files['assets/react-CCC.js']).length },
    ]);
  });

  test('passes at the limit and fails a byte over it, saying by how much', () => {
    const at = report([
      { file: 'assets/index-AAA.js', gzip: LIMIT - 1000 },
      { file: 'assets/react-CCC.js', gzip: 1000 },
    ]);
    expect(at.ok).toBe(true);
    expect(at.lines.at(-2)).toMatch(/200\.00 kB {2}total, of 200\.00 kB \(0\.00 kB left\)/);
    expect(at.lines[1]).toMatch(/assets\/index-AAA\.js \(entry\)$/);
    expect(at.lines.at(-1)).toBe('PASS');

    const over = report([{ file: 'assets/index-AAA.js', gzip: LIMIT + 1 }]);
    expect(over.ok).toBe(false);
    expect(over.lines.at(-2)).toContain('(0.00 kB over)');
    expect(over.lines.at(-1)).toMatch(/^FAIL/);
  });

  test('fails when it finds no scripts at all, rather than passing an empty build', () => {
    const empty = report([]);
    expect(empty.ok).toBe(false);
    expect(empty.lines.at(-2)).toContain('no scripts found');
  });
});

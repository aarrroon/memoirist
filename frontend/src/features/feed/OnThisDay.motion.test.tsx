import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { EntrySummary } from '../../api/lootDrops';
import css from '../../index.css?raw';
import { useUiStore } from '../../stores/ui';
import { OnThisDay } from './OnThisDay';

// On this day's opening (task 4.22, DESIGN.md §7, MO-13) under reduced motion, as a component test. jsdom draws no
// CSS, so this proves the two halves the browser check (e2e/motion.spec.ts) relies on: the list opens in the same
// render as the press, with no script animation that the reduced-motion rule couldn't reach; and its only motion is
// the `opens-in-place` utility's CSS transition, which index.css's reduced-motion rule cuts to 0.01 ms.

let reduce = true;
const animated: Element[] = [];
const realMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
const realAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');

beforeEach(() => {
  reduce = true;
  animated.length = 0;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) =>
      ({
        matches: reduce && query === '(prefers-reduced-motion: reduce)',
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  });
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element) {
      animated.push(this);
      return { finished: Promise.resolve() } as unknown as Animation;
    },
  });
});

afterEach(() => {
  useUiStore.setState({ onThisDayOpen: false });
  if (realMatchMedia) Object.defineProperty(window, 'matchMedia', realMatchMedia);
  if (realAnimate) Object.defineProperty(Element.prototype, 'animate', realAnimate);
  else delete (Element.prototype as Partial<Element>).animate;
});

const rows: EntrySummary[] = [
  {
    id: 'otd-1',
    weeklyLogId: 'w',
    entryDate: '2025-11-24',
    title: 'First night in the big room',
    previewLine: null,
    photoCount: 0,
    voiceNoteCount: 0,
    firstMediaKind: null,
    thumbnailUrl: null,
    tags: [],
    createdAt: '2025-11-24T00:00:00Z',
    unlockDate: null,
    isLocked: false,
    dateUnknown: false,
    deletedAt: null,
  },
];

/** The block of a CSS rule that starts with `header`, up to its matching brace. */
function block(source: string, header: string): string {
  const start = source.indexOf(header);
  if (start < 0) throw new Error(`index.css has no ${header}`);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') depth -= 1;
    if (depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`index.css: ${header} never closes`);
}

describe('On this day under reduced motion', () => {
  test('opens at once, in the press’s own render, and starts no script animation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <OnThisDay rows={rows} today="2026-11-24" />
      </MemoryRouter>,
    );
    const row = screen.getByRole('button', { name: /On this day/ });
    const list = document.getElementById(row.getAttribute('aria-controls') ?? '')!;

    await user.click(row);
    expect(list).toHaveAttribute('data-open');
    expect(screen.getByRole('link', { name: /First night in the big room/ })).toBeVisible();
    await user.click(row);
    expect(list).not.toHaveAttribute('data-open');
    expect(animated).toEqual([]);
  });

  test('its only motion is a CSS transition of tokens, which the reduced-motion rule cuts', () => {
    const opens = block(css, '@utility opens-in-place');
    // Grid rows and opacity, never a transform: nothing slides (DESIGN.md §7).
    expect(opens).toMatch(/grid-template-rows var\(--duration-quick\) var\(--ease-in\)/);
    expect(opens).toMatch(/transition-duration: var\(--duration-base\)/);
    expect(opens).not.toMatch(/transform|\d+ms|cubic-bezier/);

    const reduced = block(css, '@media (prefers-reduced-motion: reduce)');
    expect(reduced).toMatch(/transition-duration: 0\.01ms !important/);
    // The rule reaches every element, so the utility and the chevron's turn both end at once.
    expect(reduced).toMatch(/\*,\s*::before,\s*::after\s*\{/);
  });
});

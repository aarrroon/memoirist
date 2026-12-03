import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { leave } from './motion';

// A component test of leave() (task 4.19), as 4.23's deletes will use it: the request goes first, then the row
// leaves, then the list drops it. jsdom has no Web Animations API and no matchMedia, so the test gives both.

let reduce = false;
const animated: Element[] = [];
/** The animations still running: each ends when the test calls endNext(), never by a timer, so nothing races. */
const running: (() => void)[] = [];
const endNext = () =>
  act(async () => {
    running.shift()?.();
    // One timer turn, so every promise step that follows the end (leave's next await, the commit) has run.
    await new Promise((settled) => setTimeout(settled, 0));
  });
const realAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
const realMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');

beforeEach(() => {
  reduce = false;
  animated.length = 0;
  running.length = 0;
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
      const finished = new Promise<void>((done) => running.push(done));
      return { finished } as unknown as Animation;
    },
  });
});

afterEach(() => {
  if (realMatchMedia) Object.defineProperty(window, 'matchMedia', realMatchMedia);
  if (realAnimate) Object.defineProperty(Element.prototype, 'animate', realAnimate);
  else delete (Element.prototype as Partial<Element>).animate;
});

function List({ onDelete }: { onDelete: (name: string) => void }) {
  const [rows, setRows] = useState(['Sunday reset', 'Quiet day']);
  const refs = useRef(new Map<string, HTMLLIElement>());
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((name) => (
        <li
          key={name}
          ref={(node) => {
            if (node) refs.current.set(name, node);
          }}
        >
          <span>{name}</span>
          <button
            type="button"
            onClick={() => {
              onDelete(name);
              void leave(refs.current.get(name) ?? null, () =>
                setRows((all) => all.filter((row) => row !== name)),
              );
            }}
          >
            Delete {name}
          </button>
        </li>
      ))}
    </ul>
  );
}

test('under reduced motion a deleted row is gone at once, with nothing animated', async () => {
  reduce = true;
  const onDelete = vi.fn();
  render(<List onDelete={onDelete} />);
  await userEvent.click(screen.getByRole('button', { name: 'Delete Sunday reset' }));
  expect(onDelete).toHaveBeenCalledWith('Sunday reset');
  expect(screen.queryByText('Sunday reset')).not.toBeInTheDocument();
  expect(animated).toEqual([]);
});

test('with motion the row fades and closes first, and the list drops it after; the request went first', async () => {
  const onDelete = vi.fn();
  render(<List onDelete={onDelete} />);
  await userEvent.click(screen.getByRole('button', { name: 'Delete Sunday reset' }));
  // The request was sent at the tap; the row is still there, leaving.
  expect(onDelete).toHaveBeenCalledWith('Sunday reset');
  const row = screen.getByText('Sunday reset').closest('li');
  expect(row).toBeInTheDocument();
  expect(row?.inert).toBe(true);

  // The fade ends: the gap starts closing, and the row is still there.
  await endNext();
  expect(animated).toEqual([row, row]);
  expect(screen.getByText('Sunday reset')).toBeInTheDocument();

  // The gap is closed: only now does the list drop it.
  await endNext();
  expect(screen.queryByText('Sunday reset')).not.toBeInTheDocument();
  expect(screen.getByText('Quiet day')).toBeInTheDocument();
});

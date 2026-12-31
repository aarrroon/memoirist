import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { SHELL_ACTION } from './places';
import { ShellAction } from './ShellAction';

// The shell's bar and a screen can be drawn in the same commit (the shell remounted while the screen's data is
// already cached; the 4.27 review). The bar isn't in the document yet when the action looks for it, so the action
// has to look again.
test('an action drawn in the same commit as the bar still reaches it', async () => {
  render(
    <>
      <div id={SHELL_ACTION} data-testid="bar" />
      <main>
        <ShellAction>
          <button type="button">Edit</button>
        </ShellAction>
      </main>
    </>,
  );

  const edit = await screen.findByRole('button', { name: 'Edit' });
  expect(within(screen.getByTestId('bar')).getByRole('button', { name: 'Edit' })).toBe(edit);
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, test } from 'vitest';
import { LoadError } from './LoadState';

// *Try again* takes itself away when it works (task 4.23, UX-01, decision 15): the error block goes, and with it the
// button that had focus. The screen (#main) takes focus then, never <body>.

function Screen() {
  const [failed, setFailed] = useState(true);
  return (
    <main id="main" tabIndex={-1}>
      {failed ? (
        <LoadError error={new Error('offline')} onRetry={() => setFailed(false)} />
      ) : (
        <p>Loaded</p>
      )}
    </main>
  );
}

describe('RetryButton', () => {
  test('once the block it sits in goes, #main has focus', async () => {
    const user = userEvent.setup();
    render(<Screen />);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loaded')).toBeVisible();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  test('a press by keyboard does the same', async () => {
    const user = userEvent.setup();
    render(<Screen />);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
  });
});

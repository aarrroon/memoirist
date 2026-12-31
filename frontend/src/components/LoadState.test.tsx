import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, test } from 'vitest';
import { ApiProblem } from '../api/problem';
import { LoadError } from './LoadState';

// *Try again* takes itself away when it works (task 4.23, UX-01, decision 15): the error block goes, and with it the
// button that had focus. The screen (#main) takes focus then, never <body>.

function withClient(children: ReactNode, queryClient = new QueryClient()) {
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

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
    render(withClient(<Screen />));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loaded')).toBeVisible();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  test('a press by keyboard does the same', async () => {
    const user = userEvent.setup();
    render(withClient(<Screen />));
    await user.tab();
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
  });
});

// Task 4.25 (REVIEW.md #47, UX-15, DESIGN.md §6 `#error`): one block on every screen, in the app's own words.
describe('the Can’t reach memoirist block', () => {
  const offline = new ApiProblem('network', 0, 'TypeError: Failed to fetch');

  test('offline: the title, a line about the connection and Try again, never technical detail', () => {
    render(withClient(<LoadError error={offline} />));
    const block = screen.getByRole('alert');
    expect(screen.getByRole('heading', { level: 2, name: 'Can’t reach memoirist' })).toBeVisible();
    expect(block).toHaveTextContent(
      'Check your connection, then try again. Anything you were writing is still here.',
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
    expect(block).not.toHaveTextContent(/TypeError|fetch/);
  });

  test('a failure the server answered: its friendly sentence, never the server’s detail', () => {
    const failure = new ApiProblem('internal-error', 500, 'NullPointerException in EntryService');
    render(withClient(<LoadError error={failure} />));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Try again soon. Anything you were writing is still here.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent(/NullPointer/);
  });

  test('on a screen whose heading failed to load, it is the screen’s h1 and names the tab', () => {
    render(withClient(<LoadError error={offline} heading="h1" />));
    expect(screen.getByRole('heading', { level: 1, name: 'Can’t reach memoirist' })).toBeVisible();
    expect(document.title).toBe('Can’t reach memoirist · memoirist');
  });
});

// Task 4.25 (REVIEW.md #32, UX-12): a screen that reads two queries recovers in one press. Before, the Timeline's
// button refetched only its list, and the user query's error kept the block up.
describe('Try again refetches every failed query on screen', () => {
  const offline = () => new ApiProblem('network', 0, '');

  /** A screen with two queries, like the Timeline (its list and the user). Each fails until `online` is set. */
  function setUp() {
    const state = { online: false, calls: { list: 0, me: 0, other: 0 } };
    const read = (name: keyof typeof state.calls, value: string) => () => {
      state.calls[name] += 1;
      return state.online ? Promise.resolve(value) : Promise.reject(offline());
    };
    function TwoQueries() {
      const list = useQuery({ queryKey: ['list'], queryFn: read('list', 'Your entries') });
      const me = useQuery({ queryKey: ['me'], queryFn: read('me', 'Melbourne') });
      if ((list.isError && !list.data) || (me.isError && !me.data)) {
        return <LoadError error={list.error ?? me.error} />;
      }
      if (!list.data || !me.data) return <p>Opening…</p>;
      return <p>{`${list.data} in ${me.data}`}</p>;
    }
    // No retries, as a failure should show at once; and data stays fresh, so only a press fetches again.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    return { state, queryClient, TwoQueries };
  }

  test('when both failed, one press brings the screen back', async () => {
    const { state, queryClient, TwoQueries } = setUp();
    const user = userEvent.setup();
    render(withClient(<TwoQueries />, queryClient));
    await screen.findByRole('alert');
    await waitFor(() => expect(state.calls).toMatchObject({ list: 1, me: 1 }));

    state.online = true;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Your entries in Melbourne')).toBeVisible();
    expect(state.calls).toMatchObject({ list: 2, me: 2 });
  });

  test('a query that didn’t fail, or that no screen is using, is left alone', async () => {
    const { state, queryClient, TwoQueries } = setUp();
    // Fetched and failed earlier, but nothing on screen uses it now.
    await queryClient
      .fetchQuery({
        queryKey: ['other'],
        queryFn: () => {
          state.calls.other += 1;
          return Promise.reject(offline());
        },
      })
      .catch(() => undefined);
    // The user loaded fine; only the list failed.
    queryClient.setQueryData(['me'], 'Melbourne');
    const user = userEvent.setup();
    render(withClient(<TwoQueries />, queryClient));
    await screen.findByRole('alert');

    state.online = true;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Your entries in Melbourne')).toBeVisible();
    expect(state.calls).toEqual({ list: 2, me: 0, other: 1 });
  });
});

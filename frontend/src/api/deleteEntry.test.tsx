import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { notify } from '../lib/notify';
import { entry, photo, sealedEntry } from '../test/msw/feed';
import { server } from '../test/msw/server';
import type { Entry } from './entries';
import { useDeleteEntry } from './deleteEntry';
import { createQueryClient } from './queryClient';
import { queryKeys } from './queryKeys';

// useDeleteEntry's notice (task 4.23, decision 20, D-30): an entry with something to bring back goes to Recently
// deleted, and the toast offers Undo. An empty one (no title, no caption, no media, such as one whose uploads all
// failed, D-23) is erased at once by the server, so an Undo could only fail: the toast just says "Deleted."

vi.mock('../lib/notify', () => ({ notify: vi.fn() }));

beforeEach(() => {
  vi.mocked(notify).mockClear();
  server.use(http.delete('*/api/v1/entries/:id', () => new HttpResponse(null, { status: 204 })));
});

async function deleteCached(cached: Entry) {
  const queryClient = createQueryClient();
  queryClient.setQueryData(queryKeys.entry(cached.id), cached);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useDeleteEntry(cached.id), { wrapper });
  await act(() => result.current.mutateAsync());
  await waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
  const [message, options] = vi.mocked(notify).mock.calls[0] ?? [];
  return [message, options] as const;
}

describe('the notice after a delete', () => {
  test('an entry with words offers Undo', async () => {
    const [message, options] = await deleteCached(
      entry('entry-words', '2026-11-20', { contentText: 'Long walk.' }),
    );
    expect(message).toBe('Moved to Recently deleted');
    expect(options?.action?.label).toBe('Undo');
  });

  test('an entry with only a photo offers Undo', async () => {
    const [message] = await deleteCached(
      entry('entry-photo', '2026-11-20', { media: [photo('m', 'entry-photo')] }),
    );
    expect(message).toBe('Moved to Recently deleted');
  });

  test('a sealed Loot Drop, whose content the browser never sees (D-10), offers Undo', async () => {
    const [message] = await deleteCached(
      sealedEntry('entry-sealed', '2026-11-20', '2027-01-24T22:00:00Z'),
    );
    expect(message).toBe('Moved to Recently deleted');
  });

  test('an empty entry, which the server erased at once, says "Deleted." with no Undo', async () => {
    const [message, options] = await deleteCached(
      entry('entry-empty', '2026-11-20', { contentText: '  ' }),
    );
    expect(message).toBe('Deleted.');
    expect(options).toBeUndefined();
  });
});

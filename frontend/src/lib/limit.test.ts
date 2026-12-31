import { describe, expect, test } from 'vitest';
import { createLimit } from './limit';

// Two uploads at a time (task 4.24): never more than the limit at once, the rest start in order as places free, and a
// failure frees its place without stopping the others.

/** A job that runs until the test lets it finish, noting when it started. */
function gate(started: string[], name: string) {
  let finish!: (value: string) => void;
  let fail!: (error: Error) => void;
  const done = new Promise<string>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  return {
    job: () => {
      started.push(name);
      return done;
    },
    finish: () => finish(name),
    fail: () => fail(new Error(name)),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createLimit', () => {
  test('runs two at once and starts the next, in order, as each one settles', async () => {
    const limit = createLimit(2);
    const started: string[] = [];
    const jobs = ['a', 'b', 'c', 'd'].map((name) => gate(started, name));
    const results = jobs.map((g) => limit(g.job));

    await settle();
    expect(started).toEqual(['a', 'b']);

    jobs[1]?.finish();
    await settle();
    expect(started).toEqual(['a', 'b', 'c']);

    jobs[0]?.finish();
    jobs[2]?.finish();
    jobs[3]?.finish();
    expect(await Promise.all(results)).toEqual(['a', 'b', 'c', 'd']);
  });

  test('a failed job rejects its own promise, frees its place and stops nothing else', async () => {
    const limit = createLimit(1);
    const started: string[] = [];
    const first = gate(started, 'first');
    const second = gate(started, 'second');
    const failed = limit(first.job);
    const next = limit(second.job);

    first.fail();
    await expect(failed).rejects.toThrow('first');
    await settle();
    expect(started).toEqual(['first', 'second']);
    second.finish();
    expect(await next).toBe('second');
  });

  test('a job that throws before returning a promise is a failure, not a lost place', async () => {
    const limit = createLimit(1);
    const thrown = limit(() => {
      throw new Error('at once');
    });
    await expect(thrown).rejects.toThrow('at once');
    expect(await limit(() => Promise.resolve('after'))).toBe('after');
  });
});

// At most n jobs at once (task 4.24, REVIEW.md #4): capture and the photo dump upload two photos at a time. One upload
// at a time left the connection idle while each request was set up and answered; many at a time would make every
// photo arrive late and fight the page for a phone's bandwidth. Two keeps the line busy and the count moving.

/** Runs the job once a place is free and resolves (or rejects) with its result. */
export type Limit = <T>(job: () => Promise<T>) => Promise<T>;

// TODO(human) PRACTICE: Write createLimit(max): a function that runs the jobs given to it, never more than `max` at
//   once, starting the waiting ones in the order they were given as places free up. Each call returns the job's own
//   promise: its result, or its error. A job that fails must still free its place, and must not stop the others.
// Hint: keep a count of running jobs and a queue of `start` callbacks. A job's place is freed in `finally`, then the
//   next one in the queue starts. This is the shape of p-limit, and of a bank batch that calls a payment API with a
//   cap on parallel requests (and of a semaphore). Check: with max 2 and five jobs, the third starts only when the
//   first or second settles.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function createLimit(max: number): Limit {
  let running = 0;
  const waiting: (() => void)[] = [];
  const next = () => {
    if (running >= max) return;
    const start = waiting.shift();
    if (start) start();
  };
  return <T>(job: () => Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      waiting.push(() => {
        running++;
        // A job that throws before it returns a promise is a failed job too, not a lost place.
        Promise.resolve()
          .then(job)
          .then(resolve, reject)
          .finally(() => {
            running--;
            next();
          });
      });
      next();
    });
}
// └── END ANSWER ▲ ──

/** Uploads two at a time (task 4.24). */
export const UPLOADS_AT_ONCE = 2;

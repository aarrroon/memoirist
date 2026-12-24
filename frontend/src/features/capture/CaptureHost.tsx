import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useState,
  type ComponentProps,
  type ComponentType,
} from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { useOpening } from '../../lib/dialog';
import { useUiStore, type CaptureKind } from '../../stores/ui';
import { loadCapture, loadedCapture, type CaptureModule } from './preload';

// Where capture lives in the shell (task 4.6). This file is small and loads with the feed; the sheet and everything
// it needs (TipTap, dnd-kit, Vaul, the date picker) are split into their own chunks and fetched the first
// time capture opens, so the feed's first JavaScript stays small (design.md §6).
//
// Task 4.20: the code is fetched as soon as the Write menu opens (preload.ts, MO-03), and an empty frame of the
// sheet shows if it hasn't arrived when capture opens. The sheet stays in the page after capture closes, so Vaul can
// slide it away and the laptop dialog can fade out (MO-02); each opening still starts with a fresh form (`key`).

const LazyView = lazy(loadCapture);

// 'letter' too (task 4.16), so the design check can load the first letter's capture.
const KINDS: readonly CaptureKind[] = ['entry', 'dump', 'page', 'letter'];
const isKind = (value: string | null): value is CaptureKind =>
  value !== null && (KINDS as readonly string[]).includes(value);

const LAPTOP = '(min-width: 64rem)';
/** How long a saved entry may take to reach the feed and still be brought into view (task 4.20). */
const LANDING_WAIT = 10_000;

interface Shown {
  kind: CaptureKind;
  replyTo: string | null;
  /** The saved entry Edit opened capture on (task 4.21), or null. */
  editing: string | null;
  opening: number;
  /** Chosen once per opening: the loaded module itself when it is in, so a preloaded sheet never suspends. */
  Sheet: ComponentType<ComponentProps<CaptureModule['default']>>;
  /** The empty frame was drawn while the code loaded, so the sheet arrives without a second slide. */
  framed: boolean;
}

export function CaptureHost() {
  const capture = useUiStore((s) => s.capture);
  const replyTo = useUiStore((s) => s.replyTo);
  const editing = useUiStore((s) => s.editing);
  const openCapture = useUiStore((s) => s.openCapture);
  const [params, setParams] = useSearchParams();
  const opening = useOpening(capture !== null);
  // What the sheet shows, kept after capture closes so it slides away with the same contents.
  const [shown, setShown] = useState<Shown | null>(null);

  // `?write=entry` (or page) opens capture from a link: a home-screen shortcut later (Phase 2), and the design check,
  // which can only load a URL. The parameter is removed at once, so Back doesn't reopen it.
  const write = params.get('write');
  useEffect(() => {
    if (!isKind(write)) return;
    openCapture(write);
    setParams(
      (current) => {
        current.delete('write');
        return current;
      },
      { replace: true },
    );
  }, [write, openCapture, setParams]);

  // Set while rendering, not in an effect: React re-renders at once with the new value and no extra commit.
  if (
    capture !== null &&
    (shown?.opening !== opening ||
      shown.kind !== capture ||
      shown.replyTo !== replyTo ||
      shown.editing !== editing)
  ) {
    setShown({
      kind: capture,
      replyTo,
      editing,
      opening,
      Sheet: loadedCapture()?.default ?? LazyView,
      framed: false,
    });
  }

  return (
    <>
      <LetGoLanding />
      {shown && (
        <Suspense
          fallback={
            capture !== null && (
              <CaptureFrame
                onShown={() =>
                  setShown((now) => (now && !now.framed ? { ...now, framed: true } : now))
                }
              />
            )
          }
        >
          <shown.Sheet
            key={shown.opening}
            kind={shown.kind}
            replyTo={shown.replyTo}
            editing={shown.editing}
            open={capture !== null}
            entered={shown.framed}
          />
        </Suspense>
      )}
    </>
  );
}

/**
 * A saved entry is brought into view when the feed draws it (FeedEntry). One that never shows up (saved from another
 * screen, a refetch that failed) is let go when the screen changes or after a while, so it never jumps into view
 * later, out of the blue. Its arriving mark goes with it (task 4.20 review): drawn later, it is an entry loaded from
 * the server, which never rises (DESIGN.md §7).
 *
 * Its own component (task 4.24 review, SPRINT_PLAN 4.24 Done when: no long task over 200 ms after Save): read in
 * CaptureHost, the landing drew the closed sheet again when the feed cleared it, and Vaul reads the window's size on
 * every draw, which made the browser lay out the whole feed at once just after the saved entry was added, 86 ms of a
 * long task at 4x CPU.
 */
function LetGoLanding() {
  const landing = useUiStore((s) => s.landing);
  const { pathname } = useLocation();
  useEffect(() => useUiStore.getState().letGoLanding(), [pathname]);
  useEffect(() => {
    if (!landing) return;
    const id = setTimeout(() => useUiStore.getState().letGoLanding(), LANDING_WAIT);
    return () => clearTimeout(id);
  }, [landing]);
  return null;
}

/**
 * The sheet's empty frame (MO-03), drawn only while capture's code is still loading: the same place, colour and
 * arrival as the sheet (a dialog on a laptop), with its 56 px bar saying "Opening…". The sheet then takes its place
 * without arriving a second time.
 */
function CaptureFrame({ onShown }: { onShown: () => void }) {
  useLayoutEffect(onShown, [onShown]);
  const [laptop] = useState(() => window.matchMedia(LAPTOP).matches);
  const bar = (
    <p
      role="status"
      className="flex min-h-14 shrink-0 items-center justify-center border-b border-line text-meta text-ink-2"
    >
      Opening…
    </p>
  );
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-40 animate-fade-in bg-scrim" />
      {laptop ? (
        <div className="fixed top-1/2 left-1/2 z-40 flex h-[calc(100dvh-4rem)] max-h-180 w-[calc(100%-4rem)] max-w-240 -translate-x-1/2 -translate-y-1/2 animate-rise-in flex-col overflow-hidden rounded-lg bg-page shadow-float">
          {bar}
        </div>
      ) : (
        <div className="fixed inset-x-0 top-0 bottom-0 z-40 flex animate-panel-in flex-col bg-page md:top-8 md:rounded-t-lg">
          {bar}
        </div>
      )}
    </>
  );
}

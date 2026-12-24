import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router';
import { focusLost, focusMain } from '../../lib/dialog';
import { useUiStore } from '../../stores/ui';
import { Announcer } from './Announcer';
import { useHistoryTrail } from './history';
import { useScreenEntrance } from './screenEntrance';
import { ActionSlot } from './actionSlot';
import { SideNav } from './SideNav';
import { TabBar } from './TabBar';
import { TopBar } from './TopBar';
import { CaptureHost } from '../../features/capture/CaptureHost';
import { backOnLaptop, shellFor, tabFor } from './places';

// The app's one toaster, with Sonner, loads on the first notice (task 4.23, lib/notify.ts), never with the feed.
const Toaster = lazy(() => import('../Toaster'));

/**
 * The toaster, drawn from the first notice on. Its own component (task 4.24 review, SPRINT_PLAN 4.24 Done when: no
 * long task over 200 ms after Save): read in AppShell, the first notice drew the whole shell again (both bars, both
 * Write menus, the moon line), up to 236 ms of the task that showed a photo dump's toast at 4x CPU.
 */
function FirstToaster() {
  const toaster = useUiStore((s) => s.toaster);
  if (!toaster) return null;
  return (
    <Suspense fallback={null}>
      <Toaster />
    </Suspense>
  );
}

/**
 * When the screen changes and the control that had focus went with the old one (New Era's Save, Delete on an entry's
 * page, a dialog that closed onto a button that then left), the new screen takes focus, #main, instead of <body>,
 * where the next Tab would start again at the top (task 4.23, UX-01, the UX run's decision 15). It waits a frame, so a
 * closing dialog has handed focus back first, and it leaves alone focus that is somewhere, such as a status line the
 * new screen focused itself. Not on the first load: then focus starts at the top, with *Skip to content*.
 */
function useFocusOnNewScreen() {
  const { pathname } = useLocation();
  // The screen the effect last saw: StrictMode runs an effect twice on mount, and a first-run flag would not survive.
  const shown = useRef(pathname);
  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    const frame = requestAnimationFrame(() => {
      if (focusLost()) focusMain();
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}

// The app shell (task 4.3, DESIGN.md §3 and §4 Shell). Phone first: a top bar, the screen, and the tab bar fixed
// at the bottom; one 16 px gutter. From `md` the column is 640 px wide and centred with a 24 px gutter. From `lg`
// the bars give way to a 264 px side nav and a column up to 696 px with a 32 px gutter. The route's `handle` says
// which place is current and whether there's a back link (places.ts).
// Task 4.27: the screen sits in a container keyed by its pathname, so each new screen mounts afresh and plays its
// entrance once (screenEntrance.ts); a change of only the query (the Timeline's ?tag=) keeps it. The bars and the side
// nav sit outside it and never move. A screen's one quiet action is drawn in the top bar's slot (ShellAction.tsx).
export function AppShell() {
  const shell = shellFor(useMatches());
  const { pathname } = useLocation();
  // The bar's action slot, as state: a callback ref sets it once the bar is drawn, and the screens re-render with it.
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const entrance = useScreenEntrance();
  useFocusOnNewScreen();
  useHistoryTrail();

  return (
    <div className="lg:flex">
      {/* The first thing a keyboard reaches: past the bars, straight to the screen (DESIGN.md §8). Following a
          #fragment only scrolls and moves the caret, so the click handler moves focus itself; the next Tab then
          starts inside the screen. */}
      <a
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-30 focus:rounded-full focus:bg-page focus:px-4 focus:py-3 focus:text-body focus:font-strong focus:shadow-float"
      >
        Skip to content
      </a>
      <SideNav place={shell.place} />
      {/* pb-16 keeps the end of the screen clear of the 64 px tab bar on a phone. */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        <ActionSlot value={slot}>
          <TopBar back={shell.back} laptop={backOnLaptop(shell)} slot={setSlot} />
          {/* A sealed Loot Drop's page is one short block, centred in the space right of the side nav on a laptop
              (DESIGN.md §4 Loot Drops, design.md §10, UX-07): the column lets go of its width for it, and the block
              keeps its own 640 px and centres itself. Every other screen starts at the column's left. */}
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-160 px-4 py-6 outline-none md:px-6 lg:mx-0 lg:max-w-174 lg:px-8 lg:py-8 lg:has-[[data-centred]]:max-w-none"
          >
            <div key={pathname} className={entrance}>
              <Outlet />
            </div>
          </main>
        </ActionSlot>
      </div>
      <TabBar tab={tabFor(shell.place)} />
      {/* Capture, opened by Write (task 4.6): a sheet on a phone, a dialog on a laptop, loaded on first use. */}
      <CaptureHost />
      <FirstToaster />
      <Announcer />
      <ScrollRestoration />
    </div>
  );
}

import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { cn } from '../../lib/cn';
import { pageBefore } from './history';
import { MoonLine } from './MoonLine';
import { SHELL_ACTION, type ShellHandle } from './places';

// The phone's top bar (DESIGN.md §4 Shell): 56 px, sticky, `--page`. The Journal, Timeline, Eras and You show the
// moon date line; an inner screen shows a back link that names where it goes, in `body` 600 with an arrow, and at
// most one quiet action on the right (Edit, Edit week), which the screen draws into the box with the id SHELL_ACTION
// (ShellAction.tsx). The background spans the width, but the content sits in the same centred 640 px column as
// <main>, so on a tablet it starts on the screen's gutter (design.md §1).
// From `lg` the side nav carries the moon line, so a screen without a back link has no bar. An inner screen keeps it
// as the row at the top of the column, not sticky, spanning the space right of the side nav: the back link on the
// column's edge, the action on the far right, as in the round 3 mockup (task 4.27, UX-09, decision 31). `laptop`
// says whether the screen is inner on a laptop too (places.ts, backOnLaptop).
export function TopBar({ back, laptop }: { back: ShellHandle['back']; laptop: boolean }) {
  return (
    <header
      className={cn(
        'sticky top-0 z-10 flex h-14 shrink-0 bg-page',
        laptop ? 'lg:static' : 'lg:hidden',
      )}
    >
      <div className="mx-auto flex w-full max-w-160 items-center justify-between gap-4 px-4 md:px-6 lg:mx-0 lg:max-w-none lg:px-8">
        {back ? <BackLink {...back} /> : <MoonLine />}
        {/* The screen's one quiet action. A quiet button's 12 px sides reach into the gutter, so its word sits on
            the gutter's edge, as the back link's arrow does on the other side. */}
        <div id={SHELL_ACTION} className="-mr-3 flex shrink-0 items-center empty:hidden" />
      </div>
    </header>
  );
}

/**
 * "← Journal": a link to the place it names. When the page before this one in the tab's history is that place
 * (history.ts), a plain click goes back instead, so the reader returns to where they were (task 4.27, BM-07, the UX
 * run's decision 32); on a deep link, after a reload, or from anywhere else it links as it always did. A click that
 * opens a new tab or window (a modifier key, the middle button) is left to the link.
 */
function BackLink({ to, label }: { to: string; label: string }) {
  const { key } = useLocation();
  const navigate = useNavigate();
  return (
    <Link
      to={to}
      onClick={(event) => {
        const plain =
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey;
        if (!plain || pageBefore(key) !== to) return;
        event.preventDefault();
        void navigate(-1);
      }}
      // Text links underline under a pointer that can hover (DESIGN.md §4 Controls, task 4.22). The line is drawn
      // under the label's text only: an underline never marks an icon.
      className="flex min-h-11 items-center gap-2 text-body font-strong decoration-1 underline-offset-4 hover:underline"
    >
      <ArrowLeft size={20} aria-hidden />
      {label}
    </Link>
  );
}

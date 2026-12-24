import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { flushSync } from 'react-dom';
import type { Media } from '../api/feed';
import { cn } from '../lib/cn';
import { pictureUrl, type PictureSize } from '../lib/media';
import { frameRatio } from '../lib/photoFrame';

// The swipe (task 4.5, DESIGN.md §4 Swipe, D-41): an entry's photos in one row that scrolls sideways and snaps to
// each photo, edge to edge on a phone. Embla (D-13) does the dragging and snapping; this component adds the frame,
// the dots, the laptop arrows, the keyboard and the loading rules.
//
// - The frame takes the first photo's shape, kept between 4:5 and 1.91:1 (frameRatio), and the others are
//   cropped to it. Its space is reserved from the stored size before any photo arrives (D-17, layout shift <= 0.1).
// - Only the first photo on the screen loads at once, with high priority; every other is lazy. A photo after the
//   first gets its file only once the reader starts to swipe, then always one ahead of the one shown, so a feed
//   of busy days asks for one photo per entry (design.md §6, D-43).
// - The dots are decoration (aria-hidden). The swipe is a group labelled "Photos, 4 photos" that takes focus, so
//   the arrow keys move it, and each photo has its own alt text.

/** "Photo 2 of 4", or "Diary page" for a photo of a paper page (D-20). */
function altText(photo: Media, index: number, count: number): string {
  const kind = photo.purpose === 'PAGE_SCAN' ? 'Diary page' : 'Photo';
  return count > 1 ? `${kind} ${index + 1} of ${count}` : kind;
}

export function Swipe({
  photos,
  eagerPhotoId,
  size,
  startIndex = 0,
  onOpen,
}: {
  photos: readonly Media[];
  eagerPhotoId: string | null;
  /** Which copy to draw (D-43): the feed uses the screen copy; the entry view the original, shown whole. */
  size: PictureSize;
  /** The photo shown first: the one tapped in the feed, when the entry view opens on it (task 4.22). */
  startIndex?: number;
  /**
   * A tap on a photo that isn't a swipe (task 4.22, UX-04): the feed opens the entry at that photo. Embla 8 keeps the
   * click from a drag itself: past its 10 px `dragThreshold` its own click listener, on the viewport in the capture
   * phase, stops the click before React sees it (v7's `clickAllowed()` is gone). A finger's swipe makes no click at
   * all. The keyboard's way in is the entry's title link, so the photo stays out of the Tab order.
   */
  onOpen?: (index: number) => void;
}) {
  const count = photos.length;
  const start = Math.max(0, Math.min(count - 1, startIndex));
  const [viewport, embla] = useEmblaCarousel({
    align: 'start',
    containScroll: 'trimSnaps',
    active: count > 1,
    startIndex: start,
  });
  const [selected, setSelected] = useState(start);
  // The photos that may load their files, from..to: only the one shown until the reader shows interest (design.md
  // §6). Opened at a later photo (task 4.22), the ones before it wait too, until the reader heads back.
  const [loaded, setLoaded] = useState({ from: start, to: start });
  const [canPrev, setCanPrev] = useState(start > 0);
  const [canNext, setCanNext] = useState(start < count - 1);
  // The arrows and the keys glide in `panel` (DESIGN.md §7, task 4.19). Embla's own glide is a spring: at its default
  // it took about 810 ms, and no `duration` settles within 300 ms without overshooting (a bounce). So a press makes
  // Embla jump, and a CSS transition on the track's transform carries the photo across. It is on only after a press:
  // a drag sets the transform every frame and must follow the finger, so pointerDown turns it off. Both changes are
  // flushed at once (flushSync): Embla moves the track in its next animation frame, and a click let React commit the
  // class only after that frame, so the first press jumped (measured with a MutationObserver). Under reduced motion
  // index.css cuts the transition, and the press is a jump.
  const [gliding, setGliding] = useState(false);

  // Interest in a photo loads it and the next one; `back` also loads the one before (a drag can go either way).
  const warmUp = useCallback(
    (index: number, back = false) =>
      setLoaded(({ from, to }) => ({
        from: Math.max(0, Math.min(from, back ? index - 1 : index)),
        to: Math.max(to, Math.min(count - 1, index + 1)),
      })),
    [count],
  );

  useEffect(() => {
    if (!embla) return;
    const sync = () => {
      const index = embla.selectedScrollSnap();
      setSelected(index);
      setCanPrev(embla.canScrollPrev());
      setCanNext(embla.canScrollNext());
      warmUp(index);
    };
    const onPointerDown = () => {
      flushSync(() => setGliding(false));
      warmUp(embla.selectedScrollSnap(), true);
    };
    embla.on('select', sync);
    embla.on('reInit', sync);
    embla.on('pointerDown', onPointerDown);
    return () => {
      embla.off('select', sync);
      embla.off('reInit', sync);
      embla.off('pointerDown', onPointerDown);
    };
  }, [embla, warmUp]);

  const go = useCallback(
    (index: number) => {
      const target = Math.max(0, Math.min(count - 1, index));
      warmUp(target);
      // Set here as well as from Embla's `select`, so the dots, the alt text and the next press agree at once,
      // even before Embla has measured anything (and in jsdom, which measures nothing).
      setSelected(target);
      flushSync(() => setGliding(true));
      embla?.scrollTo(target, true);
    },
    [embla, count, warmUp],
  );

  // An arrow disappears at its end of the row. If it had focus, focus would fall to the page's top, so it moves
  // to the swipe itself, where the arrow keys carry on.
  const viewportNode = useRef<HTMLDivElement | null>(null);
  const setViewport = useCallback(
    (node: HTMLDivElement | null) => {
      viewportNode.current = node;
      // Handed to Embla as a transition (task 4.24 review, SPRINT_PLAN 4.24 Done when: no long task over 200 ms after
      // Save). Embla keeps the node in React state and measures the slides when it starts. Set from this ref, inside
      // the commit, that was an urgent update: React drew it again in the same task and ran Embla's start there too,
      // so a saved entry's swipe made the browser lay out the whole feed at once, 117 ms of the save's longest task at
      // 4x CPU. As a transition it starts in a task of its own, after the paint, when the layout is already done.
      // Opened at a later photo (the entry view, task 4.22), it is handed over at once instead: until Embla starts,
      // the track shows the first slide, whose file isn't loaded, so a late start would paint that empty frame
      // before the jump to the tapped photo (4.24 close-out, second review). Only the feed, always at photo 1, defers.
      if (start > 0) viewport(node);
      else startTransition(() => viewport(node));
    },
    [viewport, start],
  );
  const press = (index: number) => {
    go(index);
    if (index <= 0 || index >= count - 1) viewportNode.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') go(selected + 1);
    else if (event.key === 'ArrowLeft') go(selected - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(count - 1);
    else return;
    event.preventDefault();
  };

  const first = photos[0];
  if (!first) return null;
  const ratio = frameRatio(first);
  const many = count > 1;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative -mx-4 md:mx-0">
        <div
          ref={setViewport}
          // A group the keyboard can reach only when there is something to move (design.md §9).
          {...(many
            ? {
                role: 'group',
                'aria-roledescription': 'carousel',
                'aria-label': `Photos, ${count} photos`,
                tabIndex: 0,
                onKeyDown,
                onFocus: () => warmUp(selected, true),
              }
            : {})}
          // A pointer's tap on a photo opens the entry there (onOpen, task 4.22). Embla has already swallowed the
          // click if it ended a drag.
          onClick={onOpen ? () => onOpen(selected) : undefined}
          // The ratio is data, not a design value, so it travels as a custom property (D-40: no one-off sizes).
          className={cn(
            'aspect-(--frame) overflow-hidden bg-surface md:rounded-lg',
            onOpen && 'cursor-pointer',
          )}
          style={{ '--frame': String(ratio) } as CSSProperties}
        >
          <div
            className={cn(
              'flex h-full',
              gliding && 'transition-transform duration-(--duration-panel) ease-out',
            )}
          >
            {photos.map((photo, index) => {
              const eager = photo.id === eagerPhotoId;
              return (
                <div
                  key={photo.id}
                  className="h-full min-w-0 shrink-0 grow-0 basis-full"
                  aria-hidden={many && index !== selected ? true : undefined}
                >
                  {index >= loaded.from && index <= loaded.to && (
                    <img
                      src={pictureUrl(photo, size)}
                      alt={altText(photo, index, count)}
                      width={photo.width ?? undefined}
                      height={photo.height ?? undefined}
                      decoding="async"
                      {...(eager
                        ? { loading: 'eager' as const, fetchPriority: 'high' as const }
                        : { loading: 'lazy' as const })}
                      draggable={false}
                      className="size-full object-cover"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {many && (
          // Laptop only: 44 px round arrows inside the edges (DESIGN.md §4 Swipe). A phone swipes.
          <>
            {canPrev && (
              <ArrowButton side="left" label="Previous photo" onClick={() => press(selected - 1)} />
            )}
            {canNext && (
              <ArrowButton side="right" label="Next photo" onClick={() => press(selected + 1)} />
            )}
          </>
        )}
      </div>

      {many && (
        <div aria-hidden className="flex justify-center gap-2">
          {photos.map((photo, index) => (
            <span
              key={photo.id}
              data-current={index === selected || undefined}
              className={cn(
                'size-1.5 rounded-full',
                index === selected ? 'bg-accent' : 'bg-control',
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ArrowButton({
  side,
  label,
  onClick,
}: {
  side: 'left' | 'right';
  label: string;
  onClick: () => void;
}) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'absolute top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-page text-ink shadow-float lg:flex',
        side === 'left' ? 'left-4' : 'right-4',
      )}
    >
      <Icon size={20} aria-hidden />
    </button>
  );
}

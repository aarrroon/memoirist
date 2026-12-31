import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, Image, Plus } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Entry } from '../../api/entries';
import { problemMessage } from '../../api/problem';
import { queryKeys } from '../../api/queryKeys';
import MemoryDayPicker from '../../components/MemoryDayPicker';
import { Button } from '../../components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { fileProblem, isImageType, type PreparedPicture } from '../../lib/files';
import { createLimit, UPLOADS_AT_ONCE } from '../../lib/limit';
import { markArriving } from '../../lib/motion';
import { notify } from '../../lib/notify';
import { readPhotoDay, usableDay } from '../../lib/photoDate';
import { formatDay, formatWeekRange, todayIn, weekOf, type IsoDate } from '../../lib/time';
import type { CloseOptions } from '../../stores/ui';
import { ACCEPT_PHOTOS, takeDumpPicks } from './dumpPicks';
import { planDump, type DumpDay, type DumpPhoto, type PlannedEntry } from './dumpPlan';
import { preparePicture } from './prepare';
import { saveEntry, type TrayItem } from './saveEntry';

// Photo dump (D-34, F-19, DESIGN.md §4 "Photo dump: a sheet", round 3 #dump, task 4.13). The user picks many photos;
// each photo's own date is read before anything shrinks it, and the photos are shown grouped by day, oldest first,
// with the undated ones last under *Date unknown*. *File them* makes one backdated entry per day (several for a day of
// more than 20 photos) through capture's own save (saveEntry: POST with the client's id, then each upload, then the
// order), so a retry after a failed upload sends the same id, gets the same entry back (D-12) and uploads only what
// is missing. The photos are held in this component's state only, never in Zustand or the draft (files can't be
// kept there): the server owns them once they are filed.
//
// Task 4.24 (REVIEW.md #4 and #22): the picker opens with the Write menu's tap (dumpPicks.ts), each photo is prepared
// in the worker as soon as its date is read (prepare.ts), so filing mostly uploads, two entries and two uploads at a
// time, and the count moves as photos are prepared and filed. Each photo in the plan has an options button with Leave
// out, until filing starts.

interface DumpItem extends DumpPhoto {
  file: File;
  /** Being prepared since it was picked (task 4.24); the dump's photos are all PHOTO. */
  prepared: Promise<PreparedPicture>;
  /** The preparation has finished, for the count. */
  ready: boolean;
  previewUrl: string;
  status: TrayItem['status'];
  mediaId: string | null;
  error: string | null;
}

let itemCount = 0;
const nextKey = () => `dump-${++itemCount}`;

const photos = (n: number) => (n === 1 ? '1 photo' : `${n} photos`);

export interface PhotoDumpProps {
  zone: string;
  titleId: string;
  layout: 'sheet' | 'dialog';
  onRequestClose: (dirty: boolean) => void;
  /** Closes for good once everything is filed, naming the entry to bring into view (task 4.20). */
  onDone: (options?: CloseOptions) => void;
  onDirtyChange: (dirty: boolean) => void;
}

export function PhotoDump({
  zone,
  titleId,
  layout,
  onRequestClose,
  onDone,
  onDirtyChange,
}: PhotoDumpProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [items, setItems] = useState<DumpItem[]>([]);
  const [reading, setReading] = useState(0);
  const [fileMessages, setFileMessages] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const introId = useId();

  // One client id per planned entry, made the first time it is filed and reused by every retry (D-12).
  const clientIds = useRef(new Map<string, string>());
  // Every entry filed so far, by its plan key, for the toast that names their weeks.
  const filed = useRef(new Map<string, Entry>());
  // Once filing has started, the plan must not change, or a retry would match photos to the wrong entry.
  const [started, setStarted] = useState(false);

  const today = todayIn(zone);
  const days = planDump(items, today);
  const planned = days.flatMap((d) => d.entries);
  const dirty = items.some((i) => i.status !== 'uploaded');
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  // Object URLs hold the picked files in memory until they are revoked.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const held = urls.current;
    return () => held.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const markReady = (key: string) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ready: true } : i)));

  const patchItem = (key: string, patch: Partial<TrayItem>) =>
    setItems((list) =>
      list.map((i) =>
        i.key === key
          ? {
              ...i,
              ...(patch.status ? { status: patch.status } : {}),
              ...(patch.mediaId !== undefined ? { mediaId: patch.mediaId } : {}),
              ...(patch.error !== undefined ? { error: patch.error } : {}),
            }
          : i,
      ),
    );

  const addFiles = async (files: File[]) => {
    const problems: string[] = [];
    const read: Omit<DumpItem, 'prepared'>[] = [];
    setReading(files.length);
    for (const file of files) {
      if (!isImageType(file.type) || fileProblem({ type: file.type, size: 0 })) {
        // HEIC, video, a voice note: this file is marked, the rest carry on (F-19).
        problems.push(`${file.name}: not supported. Use a JPEG, PNG or WebP photo.`);
        setReading((n) => n - 1);
        continue;
      }
      // The date first: shrinking drops it (D-34).
      const day = usableDay(await readPhotoDay(file, zone), today);
      const previewUrl = URL.createObjectURL(file);
      urls.current.add(previewUrl);
      read.push({
        key: nextKey(),
        day,
        file,
        ready: false,
        previewUrl,
        status: 'waiting',
        mediaId: null,
        error: null,
      });
      setReading((n) => n - 1);
    }
    // Then each is prepared in the worker, one at a time, while the plan shows (task 4.24). Started only once the
    // batch is in the plan: a photo prepared while the later photos' dates were still being read would otherwise
    // finish before it was there to be counted, and the count would stop short.
    const added: DumpItem[] = read.map((item) => ({
      ...item,
      prepared: preparePicture(item.file, 'PHOTO'),
    }));
    setItems((list) => [...list, ...added]);
    for (const item of added) {
      // A preparation that failed still ends: the save then reports that photo (it never throws in practice).
      const done = () => markReady(item.key);
      void item.prepared.then(done, done);
    }
    setFileMessages(problems);
  };

  // Photos picked with the Write menu's tap (DW-08), before this sheet loaded or while it is open.
  const addLatest = useRef(addFiles);
  useEffect(() => {
    addLatest.current = addFiles;
  });
  useEffect(() => takeDumpPicks((files) => void addLatest.current(files)), []);

  // Leave out (FT-15): the photo goes from the plan, and focus moves to the next photo, else the one before, else
  // Choose photos, so it never falls to the page (decision 15).
  const thumbnails = useRef(new Map<string, HTMLButtonElement>());
  const keepThumbnail = useCallback((key: string, button: HTMLButtonElement | null) => {
    if (button) thumbnails.current.set(key, button);
    else thumbnails.current.delete(key);
  }, []);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const leaveOut = (key: string) => {
    const order = days.flatMap((d) => d.photos.map((p) => p.key));
    const at = order.indexOf(key);
    const next = order[at + 1] ?? order[at - 1];
    const gone = items.find((i) => i.key === key);
    if (gone) {
      URL.revokeObjectURL(gone.previewUrl);
      urls.current.delete(gone.previewUrl);
    }
    setItems((list) => list.filter((i) => i.key !== key));
    requestAnimationFrame(() =>
      (next ? thumbnails.current.get(next) : chooseButton.current)?.focus(),
    );
  };

  /** The undated photos get a real day before filing: they join that day, and aren't marked date unknown. */
  const setUndatedDay = (day: IsoDate) =>
    setItems((list) => list.map((i) => (i.day === null ? { ...i, day } : i)));

  const fileThem = useMutation({
    mutationFn: async () => {
      let failed = 0;
      // Two entries at a time, and two uploads at a time across the whole dump (task 4.24, DW-09). Two creates at
      // once are safe: the server finds or makes each week with ON CONFLICT DO NOTHING.
      const entriesAtOnce = createLimit(2);
      const uploads = createLimit(UPLOADS_AT_ONCE);
      const fileOne = async (entry: PlannedEntry<DumpItem>) => {
        // A day whose photos are all in is done; a retry leaves it alone.
        if (entry.photos.every((p) => p.status === 'uploaded')) return;
        let clientId = clientIds.current.get(entry.key);
        if (!clientId) {
          clientId = crypto.randomUUID();
          clientIds.current.set(entry.key, clientId);
        }
        try {
          const result = await saveEntry(
            {
              clientId,
              // Always a create with the same id: a retry of an entry that exists gets it back (200), so nothing
              // is duplicated, and an entry erased because none of its photos uploaded (D-23) is made again.
              saved: null,
              fields: {
                entryDate: entry.entryDate,
                templateId: null,
                title: null,
                contentJson: null,
                tagIds: [],
                soundtrack: null,
                replyToEntryId: null,
                dateUnknown: entry.dateUnknown,
              },
              items: entry.photos.map(toTrayItem),
              removedMediaIds: [],
            },
            patchItem,
            { uploads },
          );
          failed += result.failed;
          if (result.entry) filed.current.set(entry.key, result.entry);
          else filed.current.delete(entry.key);
        } catch (error) {
          // The create itself failed: every photo of this entry waits for Try again.
          const why = problemMessage(error);
          for (const photo of entry.photos) {
            if (photo.status === 'uploaded') continue;
            failed++;
            patchItem(photo.key, { status: 'failed', error: why });
          }
        }
      };
      await Promise.all(planned.map((entry) => entriesAtOnce(() => fileOne(entry))));
      return failed;
    },
    onMutate: () => {
      setMessage(null);
      setStarted(true);
    },
    onSuccess: async (failed) => {
      const entries = [...filed.current.values()];
      // Task 4.20 (DESIGN.md §7, "Photo dump filed"): the filed entries on screen rise in together once the sheet
      // has gone, and the first one filed takes focus where it is (FeedEntry, `inPlace`): the page never jumps to it,
      // since it is the oldest day, usually far down (task 4.20 review). When it isn't on screen, focus stays on Write.
      if (failed === 0) markArriving(...entries.map((entry) => entry.id));
      // The sheet doesn't wait for the feed's refetches (DW-12), only for the weeks, which the toast's Go there opens.
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.feed() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.onThisDay() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.timelines() }),
      ]);
      await queryClient.invalidateQueries({ queryKey: queryKeys.weeks() });
      if (failed === 0) {
        onDone({ land: entries[0]?.id, inPlace: true });
        // The toast in a task of its own (task 4.24 review, SPRINT_PLAN 4.24 Done when: no long task over 200 ms
        // after Save): drawn with the sheet's close, the two made one task of 230 to 250 ms at 4x CPU (the first
        // toast also loads its code). A task later is too soon to see.
        setTimeout(() => announce(entries), 0);
        return;
      }
      setMessage(
        failed === 1
          ? '1 photo didn’t upload. The rest are filed. Try again to send it.'
          : `${failed} photos didn’t upload. The rest are filed. Try again to send them.`,
      );
    },
  });

  /** F-19 step 4: a toast names the weeks the entries landed in, with Go there (D-23). */
  const announce = (entries: Entry[]) => {
    if (entries.length === 0) return;
    const sorted = [...entries].sort((a, b) => a.entryDate.localeCompare(b.entryDate));
    const first = sorted[0] as Entry;
    const weeks = new Set(sorted.map((e) => weekOf(e.entryDate).start));
    const { start, end } = weekOf(first.entryDate);
    const count = sorted.length === 1 ? '1 entry' : `${sorted.length} entries`;
    const where =
      weeks.size === 1
        ? `in the week of ${formatWeekRange(start, end, today)}`
        : // UX-13 (task 4.23): "in 2 weeks" read as two weeks from now, and a 2019 week as this year's.
          `across ${weeks.size} weeks, starting ${formatWeekRange(start, end, today)}`;
    notify(`Filed ${count} ${where}`, {
      action: { label: 'Go there', onClick: () => void navigate(`/weeks/${first.weeklyLogId}`) },
    });
  };

  const total = items.length;
  const done = items.filter((i) => i.status === 'uploaded').length;
  const failedCount = items.filter((i) => i.status === 'failed').length;
  const ready = items.filter((i) => i.ready).length;
  // The count moves as each photo is prepared, then as each is filed (task 4.24, DW-09).
  const status =
    reading > 0
      ? 'Reading the photos’ dates…'
      : fileThem.isPending
        ? `Filing ${done} of ${photos(total)}…`
        : total > 0 && ready < total && !started
          ? `Preparing ${ready} of ${photos(total)}…`
          : total > 0
            ? photos(total)
            : '';

  const pick = () => inputRef.current?.click();

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      aria-describedby={introId}
      onSubmit={(event) => {
        event.preventDefault();
        if (total > 0 && reading === 0 && !fileThem.isPending) fileThem.mutate();
      }}
    >
      {/* The 56 px bar, as in capture: Cancel, the heading over the count, and the one primary button. */}
      <div className="grid min-h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-line px-4">
        <Button
          variant="quiet"
          className="justify-self-start"
          onClick={() => onRequestClose(dirty)}
        >
          Cancel
        </Button>
        <div className="flex flex-col items-center">
          <h2 id={titleId} className="text-body font-strong">
            Photo dump
          </h2>
          <p className="text-meta text-ink-2" aria-live="polite">
            {status}
          </p>
        </div>
        <Button
          type="submit"
          variant="primary"
          className="justify-self-end"
          disabled={total === 0 || reading > 0 || fileThem.isPending}
        >
          {failedCount > 0 && !fileThem.isPending ? 'Try again' : 'File them'}
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 py-4 lg:px-8 lg:py-6">
        <div className="flex flex-col items-start gap-4">
          <p id={introId} className="text-body text-ink-2">
            One entry for each day the photos were taken. Add words to them later.
          </p>
          {total === 0 && reading === 0 && (
            <Button ref={chooseButton} onClick={pick}>
              <Image size={20} aria-hidden />
              Choose photos
            </Button>
          )}
          {message && (
            <p role="alert" className="text-body">
              {message}
            </p>
          )}
          {fileMessages.length > 0 && (
            <ul role="alert" className="flex flex-col gap-1 text-small text-danger">
              {fileMessages.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>

        {days.map((day) => (
          <DaySection
            key={day.day ?? 'unknown'}
            day={day}
            zone={zone}
            today={today}
            layout={layout}
            locked={started || fileThem.isPending}
            onDate={setUndatedDay}
            onLeaveOut={leaveOut}
            onThumbnail={keepThumbnail}
          />
        ))}

        {total > 0 && !started && !fileThem.isPending && (
          <Button className="self-start" onClick={pick} disabled={reading > 0}>
            <Plus size={20} aria-hidden />
            Add more photos
          </Button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_PHOTOS}
        aria-label="Photos to file"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length > 0) void addFiles(files);
        }}
      />
    </form>
  );
}

const toTrayItem = (item: DumpItem): TrayItem => ({
  key: item.key,
  file: item.status === 'uploaded' ? null : item.file,
  prepared: item.prepared,
  previewUrl: item.previewUrl,
  mediaType: item.file.type,
  purpose: 'PHOTO',
  status: item.status,
  mediaId: item.mediaId,
  error: item.error,
});

/** One day of the dump: its heading and count, how many entries it makes, then its photos three across. */
function DaySection({
  day,
  zone,
  today,
  layout,
  locked,
  onDate,
  onLeaveOut,
  onThumbnail,
}: {
  day: DumpDay<DumpItem>;
  zone: string;
  today: IsoDate;
  layout: 'sheet' | 'dialog';
  locked: boolean;
  onDate: (day: IsoDate) => void;
  onLeaveOut: (key: string) => void;
  /** Notes each photo's options button, by key, so Leave out can move focus to the next one. */
  onThumbnail: (key: string, button: HTMLButtonElement | null) => void;
}) {
  const headingId = useId();
  const [picking, setPicking] = useState(false);
  const heading =
    day.day === null
      ? 'Date unknown'
      : formatDay(day.day, { year: day.day.slice(0, 4) !== today.slice(0, 4) });

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h3 id={headingId} className="text-body font-strong">
          {heading}
        </h3>
        <p className="shrink-0 text-small text-ink-2">{photos(day.photos.length)}</p>
      </div>
      {day.entries.length > 1 && (
        <p className="text-small text-ink-2">
          Filed as {day.entries.length} entries, as an entry holds 20 photos at most.
        </p>
      )}
      {day.day === null && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-small text-ink-2">Filed under today until you change its date.</p>
          {!locked && (
            <Popover open={picking} onOpenChange={setPicking}>
              <PopoverTrigger asChild>
                <Button className="shrink-0">Change date</Button>
              </PopoverTrigger>
              <MemoryDayPicker
                day={null}
                zone={zone}
                label="Pick the day these photos were taken"
                onPick={(picked) => {
                  setPicking(false);
                  onDate(picked);
                }}
              />
            </Popover>
          )}
        </div>
      )}
      <ul
        aria-label={`Photos, ${heading}`}
        className={
          layout === 'dialog' ? 'grid grid-cols-5 gap-2' : 'grid grid-cols-3 gap-2 md:grid-cols-4'
        }
      >
        {day.photos.map((photo, index) => (
          <DumpThumbnail
            key={photo.key}
            photo={photo}
            name={`Photo ${index + 1} of ${day.photos.length}, ${heading}`}
            locked={locked}
            onLeaveOut={() => onLeaveOut(photo.key)}
            buttonRef={(button) => onThumbnail(photo.key, button)}
          />
        ))}
      </ul>
      {day.entries.map((entry) => (
        <EntryErrors key={entry.key} entry={entry} />
      ))}
    </section>
  );
}

/**
 * One photo of the plan. Until filing starts it is a button whose menu offers Leave out (FT-15), like capture's
 * thumbnails (MediaTray); then it is a plain picture, because the plan can't change once entries exist.
 */
function DumpThumbnail({
  photo,
  name,
  locked,
  onLeaveOut,
  buttonRef,
}: {
  photo: DumpItem;
  name: string;
  locked: boolean;
  onLeaveOut: () => void;
  buttonRef: (button: HTMLButtonElement | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const leaving = useRef(false);
  const picture = (
    <>
      <img
        src={photo.previewUrl}
        alt={locked ? name : ''}
        width={120}
        height={120}
        loading="lazy"
        decoding="async"
        className={
          photo.status === 'uploading'
            ? 'size-full object-cover opacity-60'
            : 'size-full object-cover'
        }
      />
      {photo.status === 'failed' && (
        <span className="absolute inset-0 flex items-center justify-center bg-scrim text-on-band">
          <CircleAlert size={20} aria-hidden />
          <span className="sr-only">Didn’t upload</span>
        </span>
      )}
    </>
  );
  if (locked) {
    return (
      <li className="relative aspect-square overflow-hidden rounded-sm bg-surface">{picture}</li>
    );
  }
  return (
    <li className="aspect-square">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            ref={buttonRef}
            type="button"
            aria-label={`${name}. Options`}
            className="relative size-full touch-manipulation overflow-hidden rounded-sm bg-surface"
          >
            {picture}
          </button>
        </PopoverTrigger>
        <PopoverContent
          aria-label={name}
          className="w-56 gap-1"
          // Its button is gone: PhotoDump's leaveOut puts focus on the next photo instead.
          onCloseAutoFocus={(event) => {
            if (leaving.current) event.preventDefault();
          }}
        >
          <button
            type="button"
            className="flex min-h-11 items-center rounded-sm px-3 text-left text-body hover:bg-raised focus-visible:-outline-offset-2"
            onClick={() => {
              leaving.current = true;
              setOpen(false);
              onLeaveOut();
            }}
          >
            Leave out
          </button>
        </PopoverContent>
      </Popover>
    </li>
  );
}

/** Why an entry's photos didn't upload, once, under its day (the words come from problemMessage, never the server). */
function EntryErrors({ entry }: { entry: PlannedEntry<DumpItem> }) {
  const errors = [...new Set(entry.photos.map((p) => p.error).filter((e): e is string => !!e))];
  if (errors.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-small text-danger">
      {errors.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}

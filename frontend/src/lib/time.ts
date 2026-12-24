import { TZDate } from '@date-fns/tz';
import { differenceInMonths, format } from 'date-fns';

// The one place dates are worked out and written for the screen (CLAUDE.md, .claude/rules/frontend.md, task 4.3).
// Every function that depends on "now" takes the user's IANA timezone from GET /users/me (users.timezone, default
// Australia/Melbourne) and an explicit instant. Nothing here reads the browser's zone: a Melbourne user on a laptop
// set to London still sees Melbourne's today, exactly as the server files their entries (non-negotiable 2).
//
// TZDate (from @date-fns/tz) is a Date whose getters and date-fns' format() answer in its own zone, so the zone
// travels with the value and daylight saving is the IANA database's job, not ours.

/** An ISO calendar day, "2026-10-04": what the API sends for entryDate, weekStart and the like. */
export type IsoDate = string;

/** The part of the day the moon line names: "Wednesday morning", "Wednesday at dusk" (DESIGN.md §4 Shell). */
export type PartOfDay = 'morning' | 'afternoon' | 'at dusk' | 'at night';

let lastToday: { zone: string; at: number; day: IsoDate } | null = null;

/** "Today" in the user's zone, as an ISO day. The memory-date picker's default and its upper limit (D-09). */
export function todayIn(zone: string, now: Date = new Date()): IsoDate {
  // Task 4.24 review (no long task over 200 ms after Save): one draw of the feed asks this for the same zone and
  // instant once per week and per day line, and each answer built a TZDate, the costliest part of a draw at 4x CPU.
  // The last answer is kept: the same zone and instant always give the same day.
  const at = now.getTime();
  if (lastToday && lastToday.zone === zone && lastToday.at === at) return lastToday.day;
  const day = format(new TZDate(now, zone), 'yyyy-MM-dd');
  lastToday = { zone, at, day };
  return day;
}

// TODO(human) PRACTICE: Write partOfDay(now, zone): which part of the day it is for the user, in their zone.
// DESIGN.md §4 says: morning to 12:00, afternoon to 17:00, at dusk to 21:00, then at night until midnight.
// Hint: the hour must come from the user's zone, not from now.getHours() (the browser's zone). Build a TZDate
// from the instant and the zone; time.test.ts has a Melbourne daylight-saving case where a fixed +10 offset
// would give the wrong answer. Check each boundary is half-open: 12:00 itself is afternoon.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function partOfDay(now: Date, zone: string): PartOfDay {
  const hour = new TZDate(now, zone).getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  if (hour < 21) return 'at dusk';
  return 'at night';
}
// └── END ANSWER ▲ ──

/** The moon line's greeting: "Wednesday at dusk", "Thursday morning" (DESIGN.md §4 Shell). */
export function greeting(now: Date, zone: string): string {
  const part = partOfDay(now, zone);
  const weekday = format(new TZDate(now, zone), 'EEEE');
  // "Wednesday morning" and "Wednesday afternoon" read without a joining word; the other two carry their own.
  return `${weekday} ${part}`;
}

/** Parses "2026-10-04" as that calendar day. A day has no zone, so it is held at midnight UTC and formatted there. */
function calendarDay(day: IsoDate): TZDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) throw new RangeError('Not an ISO calendar day');
  const [, year, month, date] = match;
  return new TZDate(Number(year), Number(month) - 1, Number(date), 'UTC');
}

/**
 * A calendar day in words: "Monday 26 October", or "Monday 26 October 2026" with the year. Calendar days (entryDate,
 * a week's start) are the same everywhere, so no zone is needed: only "today" depends on one.
 */
export function formatDay(day: IsoDate, options: { year?: boolean } = {}): string {
  return format(calendarDay(day), options.year ? 'EEEE d MMMM yyyy' : 'EEEE d MMMM');
}

/** The feed's day line: "Today", "Yesterday", or the day in words (DESIGN.md §4 Feed). */
export function dayLabel(day: IsoDate, zone: string, now: Date = new Date()): string {
  const today = todayIn(zone, now);
  if (day === today) return 'Today';
  const yesterday = format(
    new TZDate(calendarDay(today).getTime() - 86_400_000, 'UTC'),
    'yyyy-MM-dd',
  );
  if (day === yesterday) return 'Yesterday';
  return formatDay(day);
}

/**
 * A moment in the user's zone, in words: "Thursday 28 October 2027 at 9:00 am" (a Loot Drop's opening moment,
 * DESIGN.md §4). The time and "am" are joined by a no-break space so a line never splits "9:00 / am".
 */
export function formatMoment(instant: string | Date, zone: string): string {
  return format(new TZDate(new Date(instant), zone), "EEEE d MMMM yyyy 'at' h:mm aaa");
}

/** Whether `day` falls inside the week from `start` to `end` (both ISO days, both included). */
export function isWithin(day: IsoDate, start: IsoDate, end: IsoDate): boolean {
  // ISO days compare correctly as strings: "2026-11-23" < "2026-11-29".
  return start <= day && day <= end;
}

/**
 * A week's dates, as short as they can be read (task 4.4, the week line): "16–22 November", "30 November – 6 December",
 * "28 December 2026 – 3 January 2027". The year shows when the week crosses one.
 *
 * `today` (task 4.23, UX-13): a toast or notice also names the year when the week isn't in this year, "10–16 June
 * 2019", so a week from another year never reads as a week of this one. The feed's week line leaves it out: there,
 * the Era and the weeks around it already say when it is.
 */
export function formatWeekRange(start: IsoDate, end: IsoDate, today?: IsoDate): string {
  const from = calendarDay(start);
  const to = calendarDay(end);
  if (from.getFullYear() !== to.getFullYear()) {
    return `${format(from, 'd MMMM yyyy')} – ${format(to, 'd MMMM yyyy')}`;
  }
  const year = today !== undefined && today.slice(0, 4) !== end.slice(0, 4) ? ' yyyy' : '';
  if (from.getMonth() !== to.getMonth()) {
    return `${format(from, 'd MMMM')} – ${format(to, `d MMMM${year}`)}`;
  }
  return `${format(from, 'd')}–${format(to, `d MMMM${year}`)}`;
}

/** The laptop feed's date margin (DESIGN.md §4 Feed): the weekday over "26 Oct". */
export function dayParts(day: IsoDate): { weekday: string; short: string } {
  const date = calendarDay(day);
  return { weekday: format(date, 'EEEE'), short: format(date, 'd MMM') };
}

/** A Loot Drop's opening day in the user's zone, as the sealed card writes it: "Mon 25 Oct 2027" (DESIGN.md §4). */
export function formatOpens(instant: string | Date, zone: string): string {
  return format(new TZDate(new Date(instant), zone), 'EEE d MMM yyyy');
}

/**
 * The countdown on a sealed card: "in 362 days", "tomorrow", or "today" while the opening day has come but its
 * 9:00 am hasn't (D-23). Days are counted between calendar days in the user's zone, so a Loot Drop opening at
 * 9:00 am tomorrow is "tomorrow" at 11 pm tonight, and a daylight-saving change (a 23 or 25 hour day) can't make it
 * one off.
 */
export function countdown(instant: string | Date, zone: string, now: Date = new Date()): string {
  const days = Math.round(
    (calendarDay(format(new TZDate(new Date(instant), zone), 'yyyy-MM-dd')).getTime() -
      calendarDay(todayIn(zone, now)).getTime()) /
      86_400_000,
  );
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

/** A moment's time of day in the user's zone, as capture's "Draft saved 7:41 pm" writes it (DESIGN.md §2, meta). */
export function formatClock(instant: string | Date, zone: string): string {
  return format(new TZDate(new Date(instant), zone), 'h:mm aaa');
}

/**
 * Capture's draft line (task 4.20, DW-06): "Draft saved 7:41 pm" for a draft written today in the user's zone, and
 * for an older one the time it was really written, "Draft from 11:40 pm yesterday" or "Draft from 11:40 pm on Mon
 * 30 Nov", so last night's draft never reads as saved this morning.
 */
export function draftLabel(savedAt: string | Date, zone: string, now: Date = new Date()): string {
  const clock = formatClock(savedAt, zone);
  const ago = daysBetween(dayIn(savedAt, zone), todayIn(zone, now));
  if (ago <= 0) return `Draft saved ${clock}`;
  if (ago === 1) return `Draft from ${clock} yesterday`;
  return `Draft from ${clock} on ${chipDay(dayIn(savedAt, zone), zone, now)}`;
}

/** The Monday-to-Sunday week holding a calendar day (D-08: every week starts on Monday, for every user). */
export function weekOf(day: IsoDate): { start: IsoDate; end: IsoDate } {
  const date = calendarDay(day);
  // getDay() is 0 for Sunday; Monday is 1. Days back to Monday: Sunday 6, Monday 0, Tuesday 1, ...
  const back = (date.getDay() + 6) % 7;
  const start = new TZDate(date.getTime() - back * 86_400_000, 'UTC');
  const end = new TZDate(start.getTime() + 6 * 86_400_000, 'UTC');
  return { start: format(start, 'yyyy-MM-dd'), end: format(end, 'yyyy-MM-dd') };
}

/**
 * The memory-date chip in capture (DESIGN.md §4 Write): "Today, Wed 28 Oct", "Mon 26 Oct", or "Fri 14 Mar 2003"
 * when the day is in another year than today.
 */
export function chipDay(day: IsoDate, zone: string, now: Date = new Date()): string {
  const today = todayIn(zone, now);
  const date = calendarDay(day);
  if (day === today) return `Today, ${format(date, 'EEE d MMM')}`;
  return format(date, day.slice(0, 4) === today.slice(0, 4) ? 'EEE d MMM' : 'EEE d MMM yyyy');
}

/**
 * A calendar day as the date picker's Date (react-day-picker works in the browser's own zone): midnight of that day
 * on the browser's clock, so the picker shows the same day whatever zone the browser is in. Only the picker uses it.
 */
export function toPickerDate(day: IsoDate): Date {
  const date = calendarDay(day);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** The day the picker chose, read back on the browser's clock it was made on (toPickerDate's inverse). */
export function fromPickerDate(date: Date): IsoDate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The earliest memory date the API accepts (D-09). */
export const EARLIEST_DAY: IsoDate = '1900-01-01';

// ---------- Loot Drops (task 4.8, D-10, D-23) ----------

/** The calendar day `days` after (or before, when negative) an ISO day. Calendar days have no zone. */
export function addDays(day: IsoDate, days: number): IsoDate {
  return format(new TZDate(calendarDay(day).getTime() + days * 86_400_000, 'UTC'), 'yyyy-MM-dd');
}

/** Whole calendar days from `from` to `to` (negative when `to` comes first). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((calendarDay(to).getTime() - calendarDay(from).getTime()) / 86_400_000);
}

/** The calendar day an instant falls on in the user's zone: a Loot Drop's opening day. */
export function dayIn(instant: string | Date, zone: string): IsoDate {
  return format(new TZDate(new Date(instant), zone), 'yyyy-MM-dd');
}

// TODO(human) PRACTICE: Write unlockInstant(day, zone): the instant a Loot Drop picked for `day` opens, which is
// 09:00 on that day in the user's timezone (D-23), as the ISO string POST /entries/{id}/seal takes ("...Z").
// Hint: the browser's zone is the wrong one (non-negotiable 2), and so is a fixed offset: Melbourne is +11 in
// October and +10 in June, and 4 October 2026 is the very day its clocks go forward. TZDate takes the parts of a
// wall-clock time and a zone; getTime() is the instant. time.test.ts has Melbourne in both seasons, the change-over
// day and London, and every one of them fails if the hour is set with new Date(...) or setUTCHours.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function unlockInstant(day: IsoDate, zone: string): string {
  const date = calendarDay(day);
  const nineAm = new TZDate(date.getFullYear(), date.getMonth(), date.getDate(), 9, 0, 0, zone);
  return new Date(nineAm.getTime()).toISOString();
}
// └── END ANSWER ▲ ──

/**
 * The last day a seal can open: the API takes an unlock date at most 100 years ahead (API_CONTRACT §Entries), so
 * the picker stops the day before that anniversary, which keeps 09:00 safely inside the limit.
 */
export function latestSealDay(zone: string, now: Date = new Date()): IsoDate {
  const today = calendarDay(todayIn(zone, now));
  const anniversary = new TZDate(
    today.getFullYear() + 100,
    today.getMonth(),
    today.getDate(),
    'UTC',
  );
  return addDays(format(anniversary, 'yyyy-MM-dd'), -1);
}

/**
 * How far the travelling star's light has come (DESIGN.md §5): `travelled` is the days from the memory date to
 * today, `total` the days from the memory date to the opening day, both in the user's zone. `fraction` is
 * travelled ÷ total, kept between 0 and 1; a Loot Drop sealed on its own memory date to open the next morning, or
 * one already open, is 1 once its day has come.
 */
export function sealProgress(
  entryDate: IsoDate,
  unlockDate: string,
  zone: string,
  now: Date = new Date(),
): { travelled: number; total: number; fraction: number } {
  const total = Math.max(daysBetween(entryDate, dayIn(unlockDate, zone)), 0);
  const travelled = Math.min(Math.max(daysBetween(entryDate, todayIn(zone, now)), 0), total);
  return { travelled, total, fraction: total === 0 ? 1 : travelled / total };
}

/** "25 Oct 2026": the dates beside the star on a Loot Drop page ("Written 25 Oct 2026", DESIGN.md §4). */
export function formatShortDay(day: IsoDate): string {
  return format(calendarDay(day), 'd MMM yyyy');
}

/**
 * A Loot Drop's opening moment in two parts, so the page can keep "9:00 am" on one line (DESIGN.md §4):
 * `{ day: 'Monday 25 October 2027', time: '9:00 am' }`.
 */
export function openingParts(instant: string | Date, zone: string): { day: string; time: string } {
  const at = new TZDate(new Date(instant), zone);
  return { day: format(at, 'EEEE d MMMM yyyy'), time: format(at, 'h:mm aaa') };
}

// ---------- Quick unlock dates (task 4.16, D-33) ----------

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Days in a month of a year (month 1–12), Gregorian: what makes 31 January plus a month the 28th or 29th. */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * The same day `months` later, kept inside the month it lands in: 31 January in a month is 28 February (29 in a
 * leap year), and 29 February in a year is 28 February. Calendar days only: no zone can move them.
 */
export function addMonthsClamped(day: IsoDate, months: number): IsoDate {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const index = year * 12 + (month - 1) + months;
  const toYear = Math.floor(index / 12);
  const toMonth = (index % 12) + 1;
  return `${toYear}-${pad2(toMonth)}-${pad2(Math.min(date, daysInMonth(toYear, toMonth)))}`;
}

// TODO(human) PRACTICE: Write nextBirthday(birthday, today): the next day, strictly after `today`, that has the
// birthday's month and day. It is the "On my birthday" quick date in the seal panel (D-33), so it can never be today:
// a Loot Drop opens on a later day (F-06). Both are ISO days ("1994-08-12"); the birthday's year doesn't matter.
// Hint: compare ISO strings, they sort like dates. Someone born on 29 February needs a day in a common year: pick one
// and say why (yearsAgo, task 4.14, shows the 29th on the 28th). time.test.ts covers the day before, the day itself,
// the day after, New Year's Eve and both leap cases. new Date("1994-08-12") is midnight UTC, which is the 11th on a
// browser west of Greenwich: work on the string's parts instead.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function nextBirthday(birthday: IsoDate, today: IsoDate): IsoDate {
  const [, month, date] = birthday.split('-').map(Number) as [number, number, number];
  const year = Number(today.slice(0, 4));
  // 29 February falls on 28 February in a common year, so the letter opens before the birthday month ends.
  const inYear = (y: number) =>
    `${y}-${pad2(month)}-${pad2(Math.min(date, daysInMonth(y, month)))}`;
  const thisYear = inYear(year);
  return thisYear > today ? thisYear : inYear(year + 1);
}
// └── END ANSWER ▲ ──

export type QuickDayKey = 'month' | 'year' | 'birthday';

export interface QuickDay {
  key: QuickDayKey;
  label: string;
  day: IsoDate;
}

/**
 * The seal panel's one-tap dates (D-33, DESIGN.md §4 Seal panel): in a month, in a year, and on the next birthday
 * once one is set in Settings. Each opens at 09:00 on its day in the user's zone (unlockInstant), like a picked day.
 * A date outside what can be picked is left out: extending a seal offers only days after the current opening (D-10).
 */
export function quickDays(
  today: IsoDate,
  birthday: IsoDate | null,
  earliest: IsoDate,
  latest: IsoDate,
): QuickDay[] {
  const all: QuickDay[] = [
    { key: 'month', label: 'In a month', day: addMonthsClamped(today, 1) },
    { key: 'year', label: 'In a year', day: addMonthsClamped(today, 12) },
  ];
  if (birthday) {
    all.push({ key: 'birthday', label: 'On my birthday', day: nextBirthday(birthday, today) });
  }
  return all.filter(({ day }) => day >= earliest && day <= latest);
}

/** "Sat 28 Nov 2026": a quick date's own day under its label (DESIGN.md §4 Seal panel), always with the year. */
export function quickDayLabel(day: IsoDate): string {
  return format(calendarDay(day), 'EEE d MMM yyyy');
}

/** "28 November 2026": the first letter's opening day in a sentence (task 4.16, DESIGN.md §6 `#empty`). */
export function formatLongDay(day: IsoDate): string {
  return format(calendarDay(day), 'd MMMM yyyy');
}

/** "Opened today", "Opened yesterday" or "Opened 3 Nov 2026", in the user's zone (DESIGN.md §4, Opened Loot Drop). */
export function openedLabel(instant: string | Date, zone: string, now: Date = new Date()): string {
  const ago = daysBetween(dayIn(instant, zone), todayIn(zone, now));
  if (ago <= 0) return 'Opened today';
  if (ago === 1) return 'Opened yesterday';
  return `Opened ${formatShortDay(dayIn(instant, zone))}`;
}

// ---------- Eras (task 4.9, D-22) ----------

/**
 * An Era's dates, as short as they can be read (DESIGN.md §6, the Eras list): "23–25 Oct 2026", "30 Oct – 2 Nov
 * 2026", "25 Feb 2019 – 24 Nov 2023", "25 Oct 2026" for one day, and "2 Mar 2024 – now" while it is still going.
 */
export function formatEraDates(start: IsoDate, end: IsoDate | null): string {
  const from = calendarDay(start);
  if (end === null) return `${format(from, 'd MMM yyyy')} – now`;
  if (end === start) return format(from, 'd MMM yyyy');
  const to = calendarDay(end);
  if (from.getFullYear() !== to.getFullYear()) {
    return `${format(from, 'd MMM yyyy')} – ${format(to, 'd MMM yyyy')}`;
  }
  if (from.getMonth() !== to.getMonth()) {
    return `${format(from, 'd MMM')} – ${format(to, 'd MMM yyyy')}`;
  }
  return `${format(from, 'd')}–${format(to, 'd MMM yyyy')}`;
}

// TODO(human) PRACTICE: Write eraLength(start, end): how long an Era lasts, in words, both days included.
// Under a month it is days ("1 day", "3 days", "15 days"); under a year, months ("1 month", "7 months"); from a
// year, years and any months left ("2 years", "2 years, 7 months"). Return null when end is before start.
// Hint: "both days included" means the Era of 23–25 October is 3 days, so measure up to the day AFTER `end`.
// Count whole calendar months with date-fns' differenceInMonths on calendarDay() values (UTC midnights, so no
// daylight-saving hour can shave a day off), not days ÷ 30: 1 February to 28 February is 28 days, not a month.
// time.test.ts has each boundary. An ongoing Era passes today (todayIn(zone)) as `end`.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function eraLength(start: IsoDate, end: IsoDate): string | null {
  if (end < start) return null;
  const months = differenceInMonths(calendarDay(addDays(end, 1)), calendarDay(start));
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (months < 1) return plural(daysBetween(start, end) + 1, 'day');
  if (months < 12) return plural(months, 'month');
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest === 0 ? plural(years, 'year') : `${plural(years, 'year')}, ${plural(rest, 'month')}`;
}
// └── END ANSWER ▲ ──

/** A timezone as a person names it: "Australia/Melbourne" is "Melbourne", "America/New_York" is "New York". */
export function zoneLabel(zone: string): string {
  const last = zone.split('/').pop() ?? zone;
  return last.replaceAll('_', ' ');
}

/** A birthday in the settings row: "12 August" (the year is the user's own business, D-33). */
export function formatBirthday(day: IsoDate): string {
  return format(calendarDay(day), 'd MMMM');
}

// ---------- Week summary (task 4.10, D-25) ----------

/** A week bar's day (DESIGN.md §4 Controls, Rows): "Mon 19". The week's dates above it give the month. */
export function barDay(day: IsoDate): string {
  return format(calendarDay(day), 'EEE d');
}

// ---------- Timeline (task 4.11, D-25) ----------

/**
 * A Timeline row's date (DESIGN.md §4 Controls, Rows): "28 Oct" in `title` over "Wed" in `meta`. The month heading
 * above the rows gives the year.
 */
export function timelineDay(day: IsoDate): { short: string; weekday: string } {
  const date = calendarDay(day);
  return { short: format(date, 'd MMM'), weekday: format(date, 'EEE') };
}

/** The calendar month an ISO day falls in, as a key that sorts: "2026-10". */
export function monthKey(day: IsoDate): string {
  return day.slice(0, 7);
}

/** A Timeline month heading: "October 2026" (DESIGN.md §6, sticky month headings). */
export function formatMonth(day: IsoDate): string {
  return format(calendarDay(day), 'MMMM yyyy');
}

// ---------- Recently deleted (task 4.12, D-30) ----------

/** How long a deleted entry waits before the daily sweep may erase it (D-30; the backend's RETENTION). */
export const RETENTION_DAYS = 30;

/**
 * The hour (UTC) the daily sweep runs: 16:00, which is 02:00 or 03:00 in Melbourne (API_CONTRACT §Entries, Recently
 * deleted; RecentlyDeletedSweepJob's default cron). If the backend's cron changes, change this with it.
 */
export const SWEEP_HOUR_UTC = 16;

// TODO(human) PRACTICE: Write erasureDay(deletedAt, zone): the day, in the user's zone, on which the daily sweep
// erases an entry deleted at the instant `deletedAt` ("Erased on 27 Nov" on the Recently deleted screen).
// Hint: the sweep erases what was deleted MORE than 30 days before it runs, and it runs once a day at 16:00 UTC.
// So find the instant 30 days after the delete, then the first 16:00 UTC strictly after it, and only then turn that
// instant into a day in the user's zone (dayIn). Adding 30 days to the memory date, or to the day in Melbourne, is
// off by one for most of the day; time.test.ts has a morning, an evening, an exact-16:00 case and London.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function erasureDay(deletedAt: string, zone: string): IsoDate {
  const due = Date.parse(deletedAt) + RETENTION_DAYS * 86_400_000;
  const sweep = new Date(due);
  sweep.setUTCHours(SWEEP_HOUR_UTC, 0, 0, 0);
  // "More than 30 days": a sweep at exactly the due instant still keeps it, so the next day's sweep erases it.
  if (sweep.getTime() <= due) sweep.setUTCDate(sweep.getUTCDate() + 1);
  return dayIn(sweep, zone);
}
// └── END ANSWER ▲ ──

/** "27 Nov": the erasure day on a Recently deleted row (DESIGN.md §6 `#deleted`). It is never more than 31 days away. */
export function formatDayMonth(day: IsoDate): string {
  return format(calendarDay(day), 'd MMM');
}

// TODO(human) PRACTICE: Write yearsAgo(day, today): how On this day names a memory (task 4.14, D-32). "1 year ago",
//   "3 years ago", from the YEARS alone: every row in the strip shares today's month and day, except that a 29 February
//   entry shows on 28 February in a year with no leap day. Return null when the day isn't in an earlier year (the
//   server never sends one, but this runs on data from the network).
// Hint: compare the year parts of two ISO days; don't build Dates (the browser's zone would move a day across
//   midnight). Number.parseInt on 'YYYY' and a guard for NaN. Check: ('2024-02-29', '2025-02-28') is "1 year ago".
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function yearsAgo(day: IsoDate, today: IsoDate): string | null {
  const then = Number.parseInt(day.slice(0, 4), 10);
  const now = Number.parseInt(today.slice(0, 4), 10);
  if (Number.isNaN(then) || Number.isNaN(now) || then >= now) return null;
  const years = now - then;
  return years === 1 ? '1 year ago' : `${years} years ago`;
}
// └── END ANSWER ▲ ──

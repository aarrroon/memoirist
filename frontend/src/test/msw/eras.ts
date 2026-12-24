import type { JSONContent } from '@tiptap/react';
import type { Era, EraDetail, EraWeek } from '../../api/eras';
import type { Template } from '../../api/templates';
import { headingsDoc } from '../../lib/templateDoc';

// Sample Eras and templates for task 4.9's tests, shaped as the server sends them. An Era page's weeks come already
// filtered and counted by the server (D-22): a week whose only entries are sealed, in Recently deleted or outside
// the Era's dates is not in `weeklyLogs` at all (EraWeeksTest.onlyWeeksWithAnEntryToShowAreListed proves that).

const STAMP = '2026-11-01T00:00:00Z';

export function eraOf(
  id: string,
  title: string,
  startDate: string,
  endDate: string | null,
  overrides: Partial<Era> = {},
): Era {
  return {
    id,
    title,
    description: null,
    startDate,
    endDate,
    soundtrack: null,
    cover: null,
    pinnedInFeed: false,
    createdAt: STAMP,
    updatedAt: STAMP,
    ...overrides,
  };
}

export function eraWeek(
  id: string,
  startDate: string,
  endDate: string,
  entryCount: number,
): EraWeek {
  return { id, title: null, startDate, endDate, isClosed: false, entryCount };
}

/** An Era as GET /eras/{id} sends it. `media` is its photo and voice-note counts (task 4.26), none by default. */
export function detailOf(
  era: Era,
  weeklyLogs: EraWeek[],
  media: { photoCount: number; voiceNoteCount: number } = { photoCount: 0, voiceNoteCount: 0 },
): EraDetail {
  return { ...era, weeklyLogs, ...media };
}

/** Latest start first, as GET /eras sends them. Grampians and Japan sit inside Brunswick. */
export const brunswick = eraOf('era-bru', 'The Brunswick Years', '2024-03-02', null, {
  description: 'Five of us, one bathroom, a lemon tree that never fruits.',
  soundtrack: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
});
export const grampians = eraOf('era-gra', 'Grampians Long Weekend', '2026-10-23', '2026-10-25');
export const japan = eraOf('era-jap', 'Japan, finally', '2025-04-05', '2025-04-19');
export const uni = eraOf('era-uni', 'Uni Days', '2019-02-25', '2023-11-24');
export const sampleEras: Era[] = [grampians, japan, brunswick, uni];

/** A template whose document is one heading per prompt (task 4.29), or `contentJson` as given. */
export function template(id: string, name: string, content: string[] | JSONContent): Template {
  const contentJson = Array.isArray(content) ? headingsDoc(...content) : content;
  return {
    id,
    name,
    contentJson: contentJson as Template['contentJson'],
    createdAt: STAMP,
    updatedAt: STAMP,
  };
}

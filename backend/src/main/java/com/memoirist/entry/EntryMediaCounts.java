package com.memoirist.entry;

/**
 * How many pictures and voice notes the entries inside an Era's dates hold, as
 * {@link EntryRepository#countOpenMediaInDates} counts them (task 4.26, REVIEW.md #46): the photos and voice notes of
 * an Era page's stats row.
 *
 * @param photoCount every image, diary pages included, as in a list row's {@code photoCount}
 * @param voiceNoteCount every audio file
 */
public record EntryMediaCounts(long photoCount, long voiceNoteCount) {}

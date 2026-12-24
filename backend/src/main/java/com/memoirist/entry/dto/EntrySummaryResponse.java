package com.memoirist.entry.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.memoirist.media.MediaKind;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * One row of an entry list (API_CONTRACT, EntrySummary): the all-entries timeline, the Opened strip, Recently deleted
 * and On this day. No caption, and no media URL except On this day's {@code thumbnailUrl} (task 4.26).
 * <b>Only {@code EntryMapper} builds one</b>, for the same reason
 * as {@link EntryResponse}: it is the class that hides everything private about a sealed Loot Drop (D-10), and
 * {@code EntryMapperIsTheOnlyPathTest} fails if another source file builds it.
 *
 * <p>For a sealed entry {@code title}, {@code previewLine}, {@code photoCount}, {@code voiceNoteCount} and
 * {@code firstMediaKind} are {@code null} and {@code tags} is empty; the id, week, memory date, creation time, unlock
 * date, {@code dateUnknown} and {@code deletedAt} are not private and stay.
 *
 * @param previewLine the first line of the caption that isn't a heading, or the first heading if there is nothing else
 *     (D-24), at most 120 characters
 * @param photoCount every image, diary pages included
 * @param firstMediaKind the kind of the first media item, or {@code null} when there is none
 * @param thumbnailUrl On this day only (task 4.26): a presigned URL of the first picture's thumbnail, or of the next
 *     size up when it has none (D-43); {@code null} for an entry with no picture, for a sealed entry (which On this day
 *     never lists anyway, D-10), and on every other list, which signs nothing
 * @param locked JSON name {@code isLocked}
 * @param deletedAt set only in the Recently deleted list (task 3.11), {@code null} everywhere else
 */
public record EntrySummaryResponse(
        UUID id,
        UUID weeklyLogId,
        LocalDate entryDate,
        @Schema(nullable = true) String title,
        @Schema(nullable = true) String previewLine,
        @Schema(nullable = true) Integer photoCount,
        @Schema(nullable = true) Integer voiceNoteCount,
        @Schema(nullable = true) MediaKind firstMediaKind,
        @Schema(nullable = true) String thumbnailUrl,
        List<EntryTagResponse> tags,
        Instant createdAt,
        @Schema(nullable = true) Instant unlockDate,
        @JsonProperty("isLocked") boolean locked,
        boolean dateUnknown,
        @Schema(nullable = true) Instant deletedAt) {}

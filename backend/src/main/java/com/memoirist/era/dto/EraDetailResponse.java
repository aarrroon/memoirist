package com.memoirist.era.dto;

import com.memoirist.media.dto.MediaResponse;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * {@code GET /api/v1/eras/{eraId}}: the Era's own fields plus the weeks its dates overlap, newest first. A record
 * can't extend another, so the fields repeat {@link EraResponse}'s.
 *
 * @param photoCount the pictures (diary pages included) of the entries inside the Era's dates, leaving out sealed
 *     entries and entries in Recently deleted (D-10, D-30; task 4.26): the same entries the weeks' counts count
 * @param voiceNoteCount the voice notes of those same entries
 */
public record EraDetailResponse(
        UUID id,
        String title,
        @Schema(nullable = true) String description,
        LocalDate startDate,
        @Schema(nullable = true) LocalDate endDate,
        @Schema(nullable = true) String soundtrack,
        @Schema(nullable = true) MediaResponse cover,
        boolean pinnedInFeed,
        Instant createdAt,
        Instant updatedAt,
        List<EraWeekResponse> weeklyLogs,
        long photoCount,
        long voiceNoteCount) {}

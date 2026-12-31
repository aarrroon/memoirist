-- Task 4.26 (REVIEW.md #45, FT-12): a voice note's length, as the browser's recorder measured it, so its row can say
-- "0:05" before the file is fetched. Nullable: notes from before V4, and any upload that sends no length, keep NULL
-- and the player finds the length when it plays (task 4.7). Only audio has a length, and it is at least 1 ms.
ALTER TABLE media
    ADD COLUMN duration_ms INTEGER,
    ADD CONSTRAINT chk_media_duration CHECK (
        duration_ms IS NULL OR (duration_ms > 0 AND media_type LIKE 'audio/%')
    );

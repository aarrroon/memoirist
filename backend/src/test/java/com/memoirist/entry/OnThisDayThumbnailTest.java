package com.memoirist.entry;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import com.memoirist.user.User;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * On this day's pictures (task 4.26, REVIEW.md #29, BM-04): each row of {@code GET /entries/on-this-day} carries
 * {@code thumbnailUrl}, a presigned URL of the entry's first picture at its smallest size (the thumbnail, else the next
 * size up, D-43), or {@code null} for an entry with no picture. A sealed entry, an entry in Recently deleted and another
 * user's entry are never in the strip, and none of their files is ever signed (D-10, D-30, D-11). The other lists sign
 * nothing: their rows' {@code thumbnailUrl} is always {@code null}.
 *
 * <p>The media rows are written straight to the database: signing a URL makes no call to storage, so the keys need no
 * file behind them. The clock starts on Saturday 2026-10-31, so the strip looks for 31 October in earlier years.
 */
class OnThisDayThumbnailTest extends OnThisDayApiTest {

    private static final String SOME_DAY_AHEAD = "2027-06-01T00:00:00Z";

    @Test
    void aPhotoEntrysRowSignsItsThumbnailAndOnlyThat() {
        User alice = aUser();
        String id = entryOn(alice, "2025-10-31", "By the lake");
        String key = "users/test/otd/" + id + "/photo";
        picture(id, key, 0, key + "-thumbnail.jpg", key + "-screen.jpg");

        Map<String, Object> row = onThisDayRows(alice).getFirst();

        assertThat(row.get("thumbnailUrl").toString())
                .contains(key + "-thumbnail.jpg")
                .contains("X-Amz-Signature=");
        assertThat(onThisDayBody(alice)).doesNotContain(key + "-screen.jpg").doesNotContain(key + ".jpg");
    }

    @Test
    void aPhotoWithoutAThumbnailFallsBackToTheScreenCopyThenTheOriginal() {
        User alice = aUser();
        String withScreen = entryOn(alice, "2025-10-31", "Screen copy only");
        String screenKey = "users/test/otd/" + withScreen + "-screen.jpg";
        picture(withScreen, "users/test/otd/" + withScreen + ".jpg", 0, null, screenKey);
        String bare = entryOn(alice, "2024-10-31", "Original only");
        String originalKey = "users/test/otd/" + bare + ".jpg";
        picture(bare, originalKey, 0, null, null);

        List<Map<String, Object>> rows = onThisDayRows(alice);

        assertThat(rows.get(0).get("thumbnailUrl").toString()).contains(screenKey);
        assertThat(rows.get(1).get("thumbnailUrl").toString()).contains(originalKey);
    }

    @Test
    void theFirstPictureIsTheOneWithTheLowestPlaceAndADiaryPageCounts() {
        User alice = aUser();
        String id = entryOn(alice, "2025-10-31", "Two pictures and a note");
        String base = "users/test/otd/" + id;
        // Written out of order on purpose: the row must pick by displayOrder, not by insertion.
        picture(id, base + "/second.jpg", 2, base + "/second-thumbnail.jpg", null);
        aVoiceNote(id, base + "/note.webm", 0);
        diaryPage(id, base + "/page.png", 1, base + "/page-thumbnail.jpg");

        assertThat(onThisDayRows(alice).getFirst().get("thumbnailUrl").toString())
                .contains(base + "/page-thumbnail.jpg");
    }

    @Test
    void aVoiceNoteOrATextOnlyEntryHasNoThumbnail() {
        User alice = aUser();
        String voice = entryOn(alice, "2025-10-31", "Only a voice note");
        aVoiceNote(voice, "users/test/otd/" + voice + "/note.webm", 0);
        entryOn(alice, "2024-10-31", "Only words");

        List<Map<String, Object>> rows = onThisDayRows(alice);

        assertThat(rows).hasSize(2);
        assertThat(rows).allSatisfy(row -> assertThat(row).containsEntry("thumbnailUrl", null));
    }

    @Test
    void sealedDeletedAndAnotherUsersPhotosAreNeverSignedButAnOpenedLootDropsIs() {
        User alice = aUser();
        User bob = aUser();
        String shown = entryOn(alice, "2025-10-31", "Shown");
        picture(shown, key(shown), 0, key(shown) + "-t.jpg", null);
        String sealed = entryOn(alice, "2024-10-31", "Sealed");
        picture(sealed, key(sealed), 0, key(sealed) + "-t.jpg", null);
        sealUntil(alice, sealed, SOME_DAY_AHEAD);
        String deleted = entryOn(alice, "2023-10-31", "Deleted");
        picture(deleted, key(deleted), 0, key(deleted) + "-t.jpg", null);
        delete(alice, deleted).expectStatus().isNoContent();
        String bobs = entryOn(bob, "2025-10-31", "Bob's");
        picture(bobs, key(bobs), 0, key(bobs) + "-t.jpg", null);
        String opened = entryOn(alice, "2022-10-31", "Opened");
        picture(opened, key(opened), 0, key(opened) + "-t.jpg", null);
        sealUntil(alice, opened, "2026-11-01T00:00:00Z");
        unlockedAt(opened, "2026-10-30T00:00:00Z");

        String body = onThisDayBody(alice);

        assertThat(JsonPath.<List<String>>read(body, "$[*].id")).containsExactly(shown, opened);
        assertThat(JsonPath.<List<String>>read(body, "$[*].thumbnailUrl"))
                .satisfiesExactly(
                        url -> assertThat(url).contains(key(shown) + "-t.jpg"),
                        url -> assertThat(url).contains(key(opened) + "-t.jpg"));
        assertThat(body).doesNotContain(sealed, deleted, bobs);
        // Bob's own strip has his entry, and nothing of Alice's.
        assertThat(onThisDayBody(bob)).contains(key(bobs) + "-t.jpg").doesNotContain(shown);
    }

    @Test
    void theOtherListsSignNothingNotEvenForAPhotoEntry() {
        User alice = aUser();
        String kept = entryOn(alice, "2025-10-31", "Kept");
        picture(kept, key(kept), 0, key(kept) + "-t.jpg", null);
        String deleted = entryOn(alice, "2025-10-30", "Deleted");
        picture(deleted, key(deleted), 0, key(deleted) + "-t.jpg", null);
        delete(alice, deleted).expectStatus().isNoContent();

        String timeline = bodyText(list(alice, "").expectStatus().isOk());
        String recentlyDeleted = bodyText(client.get()
                .uri(ENTRIES + "/deleted")
                .header(HEADER, alice.getId().toString())
                .exchange()
                .expectStatus()
                .isOk());

        assertThat(JsonPath.<List<Object>>read(timeline, "$.items[*].thumbnailUrl"))
                .containsExactly((Object) null);
        assertThat(JsonPath.<List<Object>>read(recentlyDeleted, "$.items[*].thumbnailUrl"))
                .containsExactly((Object) null);
        assertThat(timeline + recentlyDeleted).doesNotContain("X-Amz-Signature");
    }

    // Helpers

    private static String key(String entryId) {
        return "users/test/otd/" + entryId;
    }

    /** A JPEG photo with the given copies ({@code null} for one it hasn't). */
    private void picture(String entryId, String objectKey, int order, String thumbnailKey, String screenKey) {
        media(entryId, objectKey, order, "image/jpeg", "PHOTO", thumbnailKey, screenKey);
    }

    private void diaryPage(String entryId, String objectKey, int order, String thumbnailKey) {
        media(entryId, objectKey, order, "image/png", "PAGE_SCAN", thumbnailKey, null);
    }

    private void media(
            String entryId,
            String objectKey,
            int order,
            String type,
            String purpose,
            String thumbnailKey,
            String screenKey) {
        jdbc.sql("""
                        INSERT INTO media (id, entry_id, object_key, media_type, purpose, display_order,
                                           file_size_bytes, thumbnail_key, screen_key)
                        VALUES (:id, :entryId, :key, :type, :purpose, :order, 2048, :thumbnail, :screen)
                        """)
                .param("id", UUID.randomUUID())
                .param("entryId", UUID.fromString(entryId))
                .param("key", objectKey)
                .param("type", type)
                .param("purpose", purpose)
                .param("order", order)
                .param("thumbnail", thumbnailKey)
                .param("screen", screenKey)
                .update();
    }
}

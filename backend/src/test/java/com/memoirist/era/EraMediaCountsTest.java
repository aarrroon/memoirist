package com.memoirist.era;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import com.memoirist.Fixtures;
import com.memoirist.IntegrationTest;
import com.memoirist.entry.Entry;
import com.memoirist.entry.EntryRepository;
import com.memoirist.user.User;
import com.memoirist.user.UserRepository;
import com.memoirist.week.WeeklyLog;
import com.memoirist.week.WeeklyLogRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * An Era's photos and voice notes (task 4.26, REVIEW.md #46, UX-19): {@code GET /eras/{eraId}} counts the pictures
 * (diary pages included) and the voice notes of the entries inside the Era's dates, by the same rules as the weeks'
 * {@code entryCount}: a sealed Loot Drop never counts (D-10), an entry in Recently deleted never counts (D-30), and
 * another user's entries are never seen (D-11). The seal is left out in the query itself; removing that clause turns
 * {@link #sealedDeletedOutsideAndAnotherUsersMediaAreNotCountedButAnOpenedLootDropsAre} red.
 *
 * <p>The Era runs from Monday 26 October to Sunday 1 November 2026. Each test makes its own users and the cleanup
 * deletes them with everything they own.
 */
@IntegrationTest
class EraMediaCountsTest {

    private static final String ERAS = "/api/v1/eras";
    private static final String HEADER = "X-Dev-User-Id";
    private static final LocalDate MONDAY = LocalDate.of(2026, 10, 26);

    @Autowired
    RestTestClient client;

    @Autowired
    UserRepository users;

    @Autowired
    WeeklyLogRepository weeks;

    @Autowired
    EntryRepository entries;

    @Autowired
    JdbcClient jdbc;

    private final List<UUID> created = new ArrayList<>();

    @AfterEach
    void deleteTheUsersThisTestMade() {
        created.forEach(id ->
                jdbc.sql("DELETE FROM users WHERE id = :id").param("id", id).update());
    }

    @Test
    void sealedDeletedOutsideAndAnotherUsersMediaAreNotCountedButAnOpenedLootDropsAre() {
        User alice = aUser();
        User bob = aUser();
        Instant now = Instant.now();
        WeeklyLog week = weeks.save(Fixtures.week(alice.getId(), MONDAY));

        // Counted: an ordinary entry with a photo, a diary page and a voice note, and a Loot Drop that has opened.
        Entry ordinary = entryOn(alice, week, MONDAY.plusDays(1));
        media(ordinary, "image/jpeg", "PHOTO", 0);
        media(ordinary, "image/png", "PAGE_SCAN", 1);
        media(ordinary, "audio/webm", "PHOTO", 2);
        Entry opened = entryOn(alice, week, MONDAY.plusDays(2));
        opened.setUnlockDate(now.minus(1, ChronoUnit.DAYS));
        entries.save(opened);
        media(opened, "image/webp", "PHOTO", 0);

        // Not counted: a sealed Loot Drop, an entry in Recently deleted, a day outside the Era, and Bob's entry.
        Entry sealed = entryOn(alice, week, MONDAY.plusDays(3));
        sealed.setUnlockDate(now.plus(30, ChronoUnit.DAYS));
        entries.save(sealed);
        photosAndNotes(sealed, 3, 2);
        Entry deleted = entryOn(alice, week, MONDAY.plusDays(4));
        photosAndNotes(deleted, 4, 1);
        jdbc.sql("UPDATE entries SET deleted_at = now() WHERE id = :id")
                .param("id", deleted.getId())
                .update();
        Entry outside =
                entryOn(alice, weeks.save(Fixtures.week(alice.getId(), MONDAY.plusWeeks(1))), MONDAY.plusDays(7));
        photosAndNotes(outside, 5, 1);
        Entry bobs = entryOn(bob, weeks.save(Fixtures.week(bob.getId(), MONDAY)), MONDAY.plusDays(1));
        photosAndNotes(bobs, 6, 1);

        String eraId = createEra(alice, "2026-10-26", "2026-11-01");

        String body = detail(alice, eraId);
        assertThat(JsonPath.<Integer>read(body, "$.photoCount"))
                .as("the photo, the diary page and the opened Loot Drop's photo")
                .isEqualTo(3);
        assertThat(JsonPath.<Integer>read(body, "$.voiceNoteCount")).isEqualTo(1);
        // The weeks' count describes the same entries: the ordinary one and the opened Loot Drop.
        assertThat(JsonPath.<Integer>read(body, "$.weeklyLogs[0].entryCount")).isEqualTo(2);
        assertThat(body)
                .doesNotContain(sealed.getId().toString(), deleted.getId().toString());
    }

    @Test
    void theCountsChangeAtOnceWhenALootDropOpensOrAnEntryIsRestored() {
        User alice = aUser();
        WeeklyLog week = weeks.save(Fixtures.week(alice.getId(), MONDAY));
        Entry sealed = entryOn(alice, week, MONDAY);
        sealed.setUnlockDate(Instant.now().plus(10, ChronoUnit.DAYS));
        entries.save(sealed);
        photosAndNotes(sealed, 2, 1);
        Entry deleted = entryOn(alice, week, MONDAY.plusDays(6));
        photosAndNotes(deleted, 1, 1);
        jdbc.sql("UPDATE entries SET deleted_at = now() WHERE id = :id")
                .param("id", deleted.getId())
                .update();
        String eraId = createEra(alice, "2026-10-26", "2026-11-01");
        assertThat(counts(alice, eraId)).containsExactly(0, 0);

        jdbc.sql("UPDATE entries SET unlock_date = now() - interval '1 day' WHERE id = :id")
                .param("id", sealed.getId())
                .update();
        assertThat(counts(alice, eraId)).containsExactly(2, 1);

        jdbc.sql("UPDATE entries SET deleted_at = NULL WHERE id = :id")
                .param("id", deleted.getId())
                .update();
        assertThat(counts(alice, eraId)).containsExactly(3, 2);
    }

    @Test
    void anEraWithNoMediaCountsZeroAndAnOngoingEraCountsEverythingFromItsStart() {
        User alice = aUser();
        WeeklyLog week = weeks.save(Fixtures.week(alice.getId(), MONDAY));
        entryOn(alice, week, MONDAY); // text only
        Entry later =
                entryOn(alice, weeks.save(Fixtures.week(alice.getId(), MONDAY.plusWeeks(5))), MONDAY.plusWeeks(5));
        photosAndNotes(later, 2, 1);
        Entry before =
                entryOn(alice, weeks.save(Fixtures.week(alice.getId(), MONDAY.minusWeeks(1))), MONDAY.minusDays(1));
        photosAndNotes(before, 4, 4);

        assertThat(counts(alice, createEra(alice, "2026-10-26", "2026-11-01"))).containsExactly(0, 0);
        assertThat(counts(alice, createEra(alice, "2026-10-26", null))).containsExactly(2, 1);
    }

    // Helpers

    private User aUser() {
        User user = users.save(Fixtures.user());
        created.add(user.getId());
        return user;
    }

    private Entry entryOn(User user, WeeklyLog week, LocalDate date) {
        return entries.save(new Entry(UUID.randomUUID(), user.getId(), week.getId(), date));
    }

    private void photosAndNotes(Entry entry, int photos, int notes) {
        for (int i = 0; i < photos; i++) {
            media(entry, "image/jpeg", "PHOTO", i);
        }
        for (int i = 0; i < notes; i++) {
            media(entry, "audio/webm", "PHOTO", photos + i);
        }
    }

    /** A media row written straight to the database: counting needs no stored file. */
    private void media(Entry entry, String type, String purpose, int order) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                        INSERT INTO media (id, entry_id, object_key, media_type, purpose, display_order, file_size_bytes)
                        VALUES (:id, :entryId, :key, :type, :purpose, :order, 2048)
                        """)
                .param("id", id)
                .param("entryId", entry.getId())
                .param("key", "users/test/era-counts/" + id)
                .param("type", type)
                .param("purpose", purpose)
                .param("order", order)
                .update();
    }

    private String createEra(User user, String start, String end) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", "Counted");
        body.put("startDate", start);
        body.put("endDate", end);
        return client.post()
                .uri(ERAS)
                .header(HEADER, user.getId().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(Map.class)
                .returnResult()
                .getResponseBody()
                .get("id")
                .toString();
    }

    private String detail(User user, String eraId) {
        return client.get()
                .uri(ERAS + "/" + eraId)
                .header(HEADER, user.getId().toString())
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
    }

    /** The Era's photo count, then its voice-note count. */
    private List<Integer> counts(User user, String eraId) {
        String body = detail(user, eraId);
        return List.of(JsonPath.<Integer>read(body, "$.photoCount"), JsonPath.<Integer>read(body, "$.voiceNoteCount"));
    }
}

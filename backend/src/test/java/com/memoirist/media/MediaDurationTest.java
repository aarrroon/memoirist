package com.memoirist.media;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import com.memoirist.user.User;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * A voice note's length (task 4.26, REVIEW.md #45, V4): the browser sends the length its recorder measured as the
 * {@code durationMs} part of the upload, the row stores it, and {@code Media.durationMs} returns it wherever the note is
 * shown, so its row can say "0:05" before the file is fetched. A picture has none. The checks are the upload's own,
 * so a sealed entry, an entry in Recently deleted and another user's entry refuse it as they refuse any upload.
 */
class MediaDurationTest extends MediaApiTest {

    private static final String SOME_DAY_AHEAD = "2026-11-30T00:00:00Z";

    private Integer durationOf(Object mediaId) {
        return jdbc.sql("SELECT duration_ms FROM media WHERE id = :id")
                .param("id", UUID.fromString(mediaId.toString()))
                .query(Integer.class)
                .optional()
                .orElse(null);
    }

    private RestTestClient.ResponseSpec voiceNote(User user, Object entryId, String durationMs) {
        return upload(user, entryId, bytes(1024, 3), "audio/webm", Map.of("durationMs", durationMs));
    }

    // Storing and returning it

    @Test
    void aVoiceNoteStoresItsLengthAndReturnsItOnTheUploadTheEntryAndTheFeed() {
        User user = aUser();
        String entryId = createTitledEntry(user);

        Map<String, Object> media =
                bodyMap(voiceNote(user, entryId, "5000").expectStatus().isCreated());

        assertThat(media).containsEntry("durationMs", 5000);
        assertThat(durationOf(media.get("id"))).isEqualTo(5000);
        String entry = bodyText(get(user, entryId).expectStatus().isOk());
        assertThat(JsonPath.<Integer>read(entry, "$.media[0].durationMs")).isEqualTo(5000);
        assertThat(JsonPath.<java.util.List<Integer>>read(feedBody(user), "$..media[*].durationMs"))
                .containsExactly(5000);
    }

    @Test
    void aPhotoAndAVoiceNoteSentWithoutALengthReturnNull() {
        User user = aUser();
        String entryId = createTitledEntry(user);

        Map<String, Object> photo = uploadPhoto(user, entryId);
        Map<String, Object> untimed = bodyMap(upload(user, entryId, bytes(1024, 4), "audio/webm")
                .expectStatus()
                .isCreated());

        assertThat(photo).containsEntry("durationMs", null);
        assertThat(untimed).containsEntry("durationMs", null);
        assertThat(durationOf(photo.get("id"))).isNull();
        assertThat(durationOf(untimed.get("id"))).isNull();
    }

    @Test
    void theLongestLengthIsADay() {
        User user = aUser();
        String entryId = createTitledEntry(user);

        assertThat(bodyMap(voiceNote(user, entryId, "86400000").expectStatus().isCreated()))
                .containsEntry("durationMs", 86400000);
        assertThat(bodyMap(voiceNote(user, entryId, "1").expectStatus().isCreated()))
                .containsEntry("durationMs", 1);
    }

    // Refused

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "86400001"})
    void aLengthOutsideOneMillisecondToADayIs400AndNothingIsStored(String durationMs) {
        User user = aUser();
        String entryId = createTitledEntry(user);

        String body =
                bodyText(voiceNote(user, entryId, durationMs).expectStatus().isBadRequest());

        assertThat(fieldErrors(body)).containsEntry("durationMs", "must be between 1 and 86400000 milliseconds");
        assertNothingWasStored();
    }

    @Test
    void aLengthSentWithAPictureIs400AndNothingIsStored() {
        User user = aUser();
        String entryId = createTitledEntry(user);

        String body = bodyText(upload(user, entryId, bytes(1024, 5), "image/jpeg", Map.of("durationMs", "5000"))
                .expectStatus()
                .isBadRequest());

        assertThat(fieldErrors(body)).containsEntry("durationMs", "only a voice note has a length");
        assertNothingWasStored();
    }

    @ParameterizedTest
    @ValueSource(strings = {"five", "1.5"})
    void aLengthThatIsNotAWholeNumberIs400MalformedRequestAndIsNotRepeated(String durationMs) {
        User user = aUser();
        String entryId = createTitledEntry(user);

        String body =
                bodyText(voiceNote(user, entryId, durationMs).expectStatus().isBadRequest());

        assertThat(problemType(body)).isEqualTo("malformed-request");
        assertThat(body).doesNotContain(durationMs);
        assertNothingWasStored();
    }

    // Whose entry, and its seal (D-10, D-11, D-30)

    @Test
    void anotherUsersEntryIs404AndNothingIsStored() {
        User alice = aUser();
        User bob = aUser();
        String entryId = createTitledEntry(alice);

        voiceNote(bob, entryId, "5000").expectStatus().isNotFound();

        assertNothingWasStored();
    }

    @Test
    void anEntryInRecentlyDeletedIs404AndNothingIsStored() {
        User user = aUser();
        String entryId = createTitledEntry(user);
        delete(user, entryId).expectStatus().isNoContent();

        voiceNote(user, entryId, "5000").expectStatus().isNotFound();

        assertNothingWasStored();
    }

    @Test
    void aSealedEntryIs409AndItsVoiceNotesLengthIsNeverShown() {
        User user = aUser();
        String entryId = createTitledEntry(user);
        voiceNote(user, entryId, "7000").expectStatus().isCreated();
        seal(user, entryId, SOME_DAY_AHEAD).expectStatus().isOk();

        String refused =
                bodyText(voiceNote(user, entryId, "5000").expectStatus().isEqualTo(409));
        assertThat(problemType(refused)).isEqualTo("entry-sealed");

        // The note already inside it is hidden with the rest of its media: no length anywhere (D-10).
        assertThat(bodyText(get(user, entryId).expectStatus().isOk())).doesNotContain("durationMs");
        assertThat(feedBody(user)).doesNotContain("durationMs");
        assertThat(mediaRowCount(entryId)).isEqualTo(1);
    }
}

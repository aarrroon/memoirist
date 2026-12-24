package com.memoirist.template;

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
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The five {@code /api/v1/templates} operations in the whole app: real Tomcat, real Postgres, real JSON. It checks each
 * row of API_CONTRACT (Templates) for the happy path, the {@code 400} and {@code 413} rules on the name and the
 * document, another user's template, the client-supplied id of D-12, and what a change or a delete does to the entries
 * that started from the template (D-06).
 *
 * <p>Since task 4.29 a template is a TipTap document ({@code contentJson}), checked with exactly an entry's rules
 * (D-05), so the document cases here mirror {@code EntryContentTest}: a disallowed node, a bad link and a document over
 * 200 KB.
 *
 * <p>Every test makes its own users and sends their id in {@code X-Dev-User-Id}, and the users (with everything that
 * hangs off them) are deleted afterwards, so the seeded dev user and the other test classes that share this Postgres
 * container are left alone.
 */
@IntegrationTest
class TemplateEndpointTest {

    private static final String TEMPLATES = "/api/v1/templates";
    private static final String HEADER = "X-Dev-User-Id";
    private static final JsonMapper JSON = JsonMapper.builder().build();

    /** What the template editor can make: a heading, bold, a list and a link (task 4.29). */
    private static final JsonNode RICH = read("""
            {"type":"doc","content":[
              {"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Where did we go?"}]},
              {"type":"paragraph","content":[
                {"type":"text","text":"Pack "},
                {"type":"text","text":"light","marks":[{"type":"bold"}]},
                {"type":"text","text":" and see "},
                {"type":"text","text":"the map","marks":[{"type":"link","attrs":{"href":"https://example.com/map"}}]}]},
              {"type":"bulletList","content":[
                {"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Food"}]}]},
                {"type":"listItem","content":[{"type":"paragraph","content":[
                  {"type":"text","text":"Weather","marks":[{"type":"italic"}]}]}]}]}]}
            """);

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

    // POST

    @Test
    void postCreatesATemplateAndAnswers201WithExactlyTheContractFields() {
        User alice = aUser();

        post(alice, json("name", "Trip day", "contentJson", RICH))
                .expectStatus()
                .isCreated()
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
                .expectBody(Map.class)
                .value(body -> {
                    // Exactly these keys: no userId, no subheadings, and nothing from a later phase.
                    assertThat(body.keySet())
                            .containsExactlyInAnyOrder("id", "name", "contentJson", "createdAt", "updatedAt");
                    assertThat(UUID.fromString(body.get("id").toString())).isNotNull();
                    assertThat(body).containsEntry("name", "Trip day");
                    assertThat(body.get("contentJson")).isEqualTo(asMap(RICH));
                    // ISO-8601 instants, never numbers: parsing fails on anything else.
                    assertThat(Instant.parse(body.get("createdAt").toString())).isNotNull();
                    assertThat(Instant.parse(body.get("updatedAt").toString())).isNotNull();
                });

        assertThat(countTemplates(alice)).isEqualTo(1);
    }

    @Test
    void theRowIsOwnedByTheUserInTheHeaderAndHoldsTheDocumentAsARealJsonObject() {
        User alice = aUser();

        String id = createTemplate(alice, json("name", "Check-in", "contentJson", doc("Zebra", "Apple", "Mango")));

        assertThat(row(id)).containsEntry("user_id", alice.getId()).containsEntry("name", "Check-in");
        // The same document, its headings in the order sent, stored as a JSON object and not as a string.
        assertThat(storedDocument(id)).isEqualTo(doc("Zebra", "Apple", "Mango"));
        assertThat(jdbc.sql("SELECT jsonb_typeof(content_json) FROM templates WHERE id = :id")
                        .param("id", UUID.fromString(id))
                        .query(String.class)
                        .single())
                .isEqualTo("object");
    }

    @Test
    void anEmptyDocumentIsSavedAsSent() {
        User alice = aUser();

        post(alice, json("name", "Blank page", "contentJson", doc()))
                .expectStatus()
                .isCreated()
                .expectBody()
                .jsonPath("$.contentJson.type")
                .isEqualTo("doc")
                .jsonPath("$.contentJson.content.length()")
                .isEqualTo(1)
                .jsonPath("$.contentJson.content[0].type")
                .isEqualTo("paragraph");

        assertThat(storedDocument(onlyTemplateId(alice))).isEqualTo(doc());
    }

    @Test
    void theNameIsStrippedAndTheDocumentIsKeptExactlyAsSent() {
        User alice = aUser();

        post(alice, json("name", "  Spiralling check-in \n", "contentJson", doc(" What happened? ", "Gratitude")))
                .expectStatus()
                .isCreated()
                .expectBody()
                .jsonPath("$.name")
                .isEqualTo("Spiralling check-in")
                // Spaces inside the document are the writer's, so nothing in it is trimmed.
                .jsonPath("$.contentJson.content[0].content[0].text")
                .isEqualTo(" What happened? ")
                .jsonPath("$.contentJson.content[1].content[0].text")
                .isEqualTo("Gratitude");
    }

    @Test
    void thePromptsMayHoldAnyTextIncludingQuotesEmojiAndNonLatinLetters() {
        User alice = aUser();
        JsonNode odd = doc("What's \"next\"?", "Mood 🙂", "今日は何をしましたか", "<b>not html</b>");

        String id = createTemplate(alice, json("name", "Odd", "contentJson", odd));

        get(alice, TEMPLATES + "/" + id)
                .expectStatus()
                .isOk()
                .expectBody(Map.class)
                .value(body -> assertThat(body.get("contentJson")).isEqualTo(asMap(odd)));
    }

    @Test
    void theServerPicksADifferentIdForEachTemplateWhenTheClientSendsNone() {
        User alice = aUser();

        String first = createTemplate(alice, json("name", "A", "contentJson", doc()));
        String second = createTemplate(alice, json("name", "A", "contentJson", doc()));

        assertThat(first).isNotEqualTo(second);
        assertThat(countTemplates(alice)).as("the same name twice is allowed").isEqualTo(2);
    }

    @Test
    void aUserIdOrTimestampsInTheBodyChangeNothing() {
        User alice = aUser();
        User bob = aUser();

        String id = createTemplate(
                alice,
                json(
                        "name", "Mine",
                        "contentJson", doc(),
                        "userId", bob.getId().toString(),
                        "createdAt", "2001-01-01T00:00:00Z",
                        "updatedAt", "2001-01-01T00:00:00Z"));

        assertThat(row(id)).containsEntry("user_id", alice.getId());
        assertThat(createdAt(id)).isAfter(OffsetDateTime.parse("2020-01-01T00:00:00Z"));
        assertThat(countTemplates(bob)).isZero();
    }

    // POST: the client's own id (D-12)

    @Test
    void aClientSuppliedIdIsUsedAndAnswers201() {
        User alice = aUser();
        UUID id = UUID.randomUUID();

        post(alice, json("id", id.toString(), "name", "Trip day", "contentJson", doc("Where?")))
                .expectStatus()
                .isCreated()
                .expectBody()
                .jsonPath("$.id")
                .isEqualTo(id.toString());

        assertThat(row(id.toString())).containsEntry("user_id", alice.getId());
    }

    @Test
    void replayingTheSameIdAnswers200WithTheStoredTemplateAndAppliesNothing() {
        User alice = aUser();
        UUID id = UUID.randomUUID();
        createTemplate(alice, json("id", id.toString(), "name", "Trip day", "contentJson", doc("Where?")));

        // The retry carries a different body. It is not applied: the answer is what is stored.
        post(alice, json("id", id.toString(), "name", "A different name", "contentJson", doc("Other", "More")))
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.id")
                .isEqualTo(id.toString())
                .jsonPath("$.name")
                .isEqualTo("Trip day")
                .jsonPath("$.contentJson.content[0].content[0].text")
                .isEqualTo("Where?")
                .jsonPath("$.contentJson.content.length()")
                .isEqualTo(1);

        assertThat(countTemplates(alice)).isEqualTo(1);
        assertThat(row(id.toString())).containsEntry("name", "Trip day");
    }

    @Test
    void aReplayIsAnsweredFromTheStoreEvenWhenItsDocumentWouldBeRefused() {
        User alice = aUser();
        UUID id = UUID.randomUUID();
        createTemplate(alice, json("id", id.toString(), "name", "Trip day", "contentJson", doc("Where?")));

        // A retry is answered with what is stored before its body is looked at (D-12), as an entry's is.
        post(alice, json("id", id.toString(), "name", "Trip day", "contentJson", json("type", "image")))
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.contentJson.content[0].content[0].text")
                .isEqualTo("Where?");
    }

    @Test
    void anIdThatAnotherUserHasIs409ConflictAndRevealsNothing() {
        User alice = aUser();
        User bob = aUser();
        UUID id = UUID.randomUUID();
        createTemplate(
                alice,
                json("id", id.toString(), "name", "Alice's private ritual", "contentJson", doc("Secret prompt")));

        post(bob, json("id", id.toString(), "name", "Bob tries", "contentJson", doc()))
                .expectStatus()
                .isEqualTo(409)
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody(String.class)
                .value(body -> {
                    assertThat(JsonPath.<String>read(body, "$.type")).isEqualTo("urn:memoirist:problem:conflict");
                    assertThat(JsonPath.<Integer>read(body, "$.status")).isEqualTo(409);
                    // Nothing of Alice's, and not even the id that was sent.
                    assertThat(body)
                            .doesNotContain("Alice")
                            .doesNotContain("private")
                            .doesNotContain("Secret")
                            .doesNotContain(id.toString())
                            .doesNotContain(alice.getId().toString());
                });

        assertThat(countTemplates(bob)).isZero();
        assertThat(row(id.toString()))
                .containsEntry("user_id", alice.getId())
                .containsEntry("name", "Alice's private ritual");
    }

    @Test
    void aUserWhoIsNotThereIs404AndNothingIsCreated() {
        UUID nobody = UUID.randomUUID();
        long before =
                jdbc.sql("SELECT count(*) FROM templates").query(Long.class).single();

        client.post()
                .uri(TEMPLATES)
                .header(HEADER, nobody.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .body(json("name", "Ghost", "contentJson", doc()))
                .exchange()
                .expectStatus()
                .isNotFound()
                .expectBody(String.class)
                .value(body -> {
                    assertThat(JsonPath.<String>read(body, "$.type")).isEqualTo("urn:memoirist:problem:not-found");
                    assertThat(body).doesNotContain(nobody.toString());
                });

        assertThat(jdbc.sql("SELECT count(*) FROM templates").query(Long.class).single())
                .isEqualTo(before);
    }

    // POST and PUT: the 400 rules on the fields

    @Test
    void theNameAndTheDocumentAreRequiredAndAnEmptyBodyNamesBoth() {
        User alice = aUser();

        assertThat(fieldErrorsOfPost(alice, json()))
                .containsOnly(Map.entry("name", "must not be null"), Map.entry("contentJson", "must not be null"));
        assertThat(fieldErrorsOfPost(alice, json("name", "Only a name")))
                .containsOnly(Map.entry("contentJson", "must not be null"));
        assertThat(fieldErrorsOfPost(alice, json("contentJson", doc())))
                .containsOnly(Map.entry("name", "must not be null"));
        // null is the same as leaving the field out.
        assertThat(fieldErrorsOfPost(alice, json("name", null, "contentJson", null)))
                .containsOnly(Map.entry("name", "must not be null"), Map.entry("contentJson", "must not be null"));
        assertThat(countTemplates(alice)).isZero();
    }

    @Test
    void aNameOfOnlySpacesIsEmptyAfterStrippingAndIsRejected() {
        User alice = aUser();

        assertThat(fieldErrorsOfPost(alice, json("name", "     ", "contentJson", doc())))
                .containsOnly(Map.entry("name", "size must be between 1 and 100"));
    }

    @Test
    void aNameOf100CharactersIsSavedAndOf101IsRejected() {
        User alice = aUser();

        post(alice, json("name", "n".repeat(100), "contentJson", doc()))
                .expectStatus()
                .isCreated();
        assertThat(fieldErrorsOfPost(alice, json("name", "n".repeat(101), "contentJson", doc())))
                .containsOnly(Map.entry("name", "size must be between 1 and 100"));
        assertThat(countTemplates(alice)).isEqualTo(1);
    }

    // POST and PUT: the document's rules, an entry's (D-05)

    @Test
    void aDocumentThatBreaksAnEntrysRulesIs400OnContentJsonAndNothingIsSaved() {
        User alice = aUser();
        Map<String, Object> notAllowed = new LinkedHashMap<>();
        notAllowed.put("an image node", read("""
                {"type":"doc","content":[{"type":"image","attrs":{"src":"https://example.com/secret.png"}}]}"""));
        notAllowed.put("an underline mark", read("""
                {"type":"doc","content":[{"type":"paragraph","content":[
                  {"type":"text","text":"secret words","marks":[{"type":"underline"}]}]}]}"""));
        notAllowed.put("a javascript: link", read("""
                {"type":"doc","content":[{"type":"paragraph","content":[
                  {"type":"text","text":"secret words","marks":[{"type":"link","attrs":{"href":"javascript:alert(1)"}}]}]}]}"""));
        notAllowed.put("a heading level of 4", read("""
                {"type":"doc","content":[{"type":"heading","attrs":{"level":4},"content":[{"type":"text","text":"x"}]}]}"""));
        notAllowed.put("an html field", read("""
                {"type":"doc","content":[{"type":"paragraph","html":"<script>secret</script>"}]}"""));
        notAllowed.put("a string", "secret words");
        notAllowed.put("a list", List.of("Where?", "Who?"));
        notAllowed.put("a node that is not a doc", json("type", "paragraph"));

        notAllowed.forEach((what, document) -> {
            String body = post(alice, json("name", "Bad", "contentJson", document))
                    .expectStatus()
                    .isBadRequest()
                    .expectBody(String.class)
                    .returnResult()
                    .getResponseBody();

            assertThat(JsonPath.<String>read(body, "$.type"))
                    .as(what)
                    .isEqualTo("urn:memoirist:problem:validation-failed");
            assertThat(JsonPath.<Map<String, String>>read(body, "$.fieldErrors"))
                    .as(what)
                    .containsOnlyKeys("contentJson");
            // The message says where, never what was sent (API_CONTRACT, Errors).
            assertThat(body)
                    .as(what)
                    .doesNotContain("secret")
                    .doesNotContain("javascript")
                    .doesNotContain("underline")
                    .doesNotContain("image");
        });
        assertThat(countTemplates(alice)).isZero();
    }

    @Test
    void aDocumentOfExactly200KbIsSavedAndOneByteMoreIs413() {
        User alice = aUser();
        // The heading's frame around its text, counted the way the check counts: compact UTF-8 JSON.
        int frame = doc("").toString().length();

        createTemplate(alice, json("name", "At the limit", "contentJson", doc("a".repeat(200 * 1024 - frame))));

        String body = post(alice, json("name", "Too big", "contentJson", doc("a".repeat(200 * 1024 - frame + 1))))
                .expectStatus()
                .isEqualTo(413)
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
        assertThat(JsonPath.<String>read(body, "$.type")).isEqualTo("urn:memoirist:problem:payload-too-large");
        assertThat(body).doesNotContain("aaaaa").doesNotContain("Too big");
        assertThat(countTemplates(alice)).as("only the one at the limit").isEqualTo(1);
    }

    @Test
    void putRejectsTheSameWrongFieldsAndLeavesTheTemplateAlone() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Keep me", "contentJson", doc("One", "Two")));
        OffsetDateTime updatedBefore = updatedAt(id);

        for (Map<String, Object> bad : List.of(
                json("name", "", "contentJson", doc("One")),
                json("name", "Renamed", "contentJson", json("type", "doc", "content", List.of(json("type", "image")))),
                json("name", "Renamed", "contentJson", "not a document"),
                json("name", "Renamed"),
                json("contentJson", doc("One")))) {
            put(alice, id, bad)
                    .expectStatus()
                    .isBadRequest()
                    .expectBody(String.class)
                    .value(body -> assertThat(JsonPath.<String>read(body, "$.type"))
                            .isEqualTo("urn:memoirist:problem:validation-failed"));
        }
        put(alice, id, json("name", "Renamed", "contentJson", doc("a".repeat(300 * 1024))))
                .expectStatus()
                .isEqualTo(413);

        assertThat(row(id)).containsEntry("name", "Keep me");
        assertThat(storedDocument(id)).isEqualTo(doc("One", "Two"));
        assertThat(updatedAt(id)).isEqualTo(updatedBefore);
    }

    @Test
    void unreadableInputIs400MalformedRequestNotAValidationFailure() {
        User alice = aUser();

        for (String broken : List.of(
                "{",
                "[]",
                "{\"name\": {\"not\": \"a string\"}, \"contentJson\": {\"type\": \"doc\"}}",
                "{\"name\": \"x\", \"contentJson\": {\"type\": \"doc\"}, \"id\": \"not-a-uuid\"}")) {
            postRaw(alice, broken)
                    .expectStatus()
                    .isBadRequest()
                    .expectBody(String.class)
                    .value(body -> {
                        assertThat(JsonPath.<String>read(body, "$.type"))
                                .isEqualTo("urn:memoirist:problem:malformed-request");
                        assertThat(body).doesNotContain("a string").doesNotContain("not-a-uuid");
                    });
        }
        assertThat(countTemplates(alice)).isZero();
    }

    @Test
    void aBodyThatIsNotJsonIs415() {
        User alice = aUser();

        client.post()
                .uri(TEMPLATES)
                .header(HEADER, alice.getId().toString())
                .contentType(MediaType.TEXT_PLAIN)
                .body("name=Trip")
                .exchange()
                .expectStatus()
                .isEqualTo(415)
                .expectBody()
                .jsonPath("$.type")
                .isEqualTo("urn:memoirist:problem:unsupported-media-type");
    }

    // GET /templates

    @Test
    void theListIsTheUsersOwnTemplatesByNameIgnoringCaseAndAccents() {
        User alice = aUser();
        User bob = aUser();
        for (String name : List.of("banana", "Zucchini", "Apple", "Éclair", "cherry")) {
            createTemplate(alice, json("name", name, "contentJson", doc("a")));
        }
        createTemplate(bob, json("name", "Bob's", "contentJson", doc()));

        get(alice, TEMPLATES)
                .expectStatus()
                .isOk()
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
                .expectBody(String.class)
                .value(body -> {
                    assertThat(JsonPath.<List<String>>read(body, "$[*].name"))
                            .containsExactly("Apple", "banana", "cherry", "Éclair", "Zucchini");
                    // The same shape as one template, the whole document included.
                    assertThat(JsonPath.<Map<String, Object>>read(body, "$[0]").keySet())
                            .containsExactlyInAnyOrder("id", "name", "contentJson", "createdAt", "updatedAt");
                    assertThat(JsonPath.<String>read(body, "$[0].contentJson.content[0].type"))
                            .isEqualTo("heading");
                    assertThat(body).doesNotContain("Bob's");
                });
    }

    @Test
    void templatesWithTheSameNameAreListedOldestFirst() {
        User alice = aUser();
        String first = createTemplate(alice, json("name", "Trip day", "contentJson", doc("first")));
        String second = createTemplate(alice, json("name", "Trip day", "contentJson", doc("second")));
        String third = createTemplate(alice, json("name", "Trip day", "contentJson", doc("third")));

        get(alice, TEMPLATES)
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .value(body ->
                        assertThat(JsonPath.<List<String>>read(body, "$[*].id")).containsExactly(first, second, third));
    }

    @Test
    void aUserWithNoTemplatesGetsAnEmptyListAndSoDoesAUserWhoIsNotThere() {
        User alice = aUser();

        get(alice, TEMPLATES).expectStatus().isOk().expectBody().json("[]");
        client.get()
                .uri(TEMPLATES)
                .header(HEADER, UUID.randomUUID().toString())
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .json("[]");
    }

    // GET /templates/{id}

    @Test
    void oneTemplateComesBackInTheSameShapeAsWhenItWasCreated() {
        User alice = aUser();
        Map<?, ?> made = post(alice, json("name", "Night out", "contentJson", RICH))
                .expectStatus()
                .isCreated()
                .expectBody(Map.class)
                .returnResult()
                .getResponseBody();

        get(alice, TEMPLATES + "/" + made.get("id"))
                .expectStatus()
                .isOk()
                .expectBody(Map.class)
                .value(body -> assertThat(body).isEqualTo(made));
    }

    @Test
    void anotherUsersTemplateIs404OnEveryOperationAndStaysAsItWas() {
        User alice = aUser();
        User bob = aUser();
        String id = createTemplate(alice, json("name", "Alice's", "contentJson", doc("Private prompt")));
        OffsetDateTime updatedBefore = updatedAt(id);

        for (RestTestClient.ResponseSpec response : List.of(
                get(bob, TEMPLATES + "/" + id),
                put(bob, id, json("name", "Bob's now", "contentJson", doc())),
                // Looked up before the document is checked: a bad body changes nothing about the 404.
                put(bob, id, json("name", "Bob's now", "contentJson", json("type", "image"))),
                delete(bob, id))) {
            response.expectStatus()
                    .isNotFound()
                    .expectHeader()
                    .contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                    .expectBody(String.class)
                    .value(body -> {
                        assertThat(JsonPath.<String>read(body, "$.type")).isEqualTo("urn:memoirist:problem:not-found");
                        // "instance" is the request path, which the client sent itself (RFC 9457); the rest says
                        // nothing.
                        assertThat(JsonPath.<String>read(body, "$.detail")).isEqualTo("Template not found.");
                        assertThat(body)
                                .doesNotContain("Alice")
                                .doesNotContain("Private prompt")
                                .doesNotContain(alice.getId().toString());
                    });
        }

        assertThat(row(id)).containsEntry("user_id", alice.getId()).containsEntry("name", "Alice's");
        assertThat(storedDocument(id)).isEqualTo(doc("Private prompt"));
        assertThat(updatedAt(id)).isEqualTo(updatedBefore);
        assertThat(countTemplates(bob)).isZero();
    }

    @Test
    void aTemplateThatDoesNotExistLooksExactlyLikeSomeoneElses() {
        User alice = aUser();
        String nothing = UUID.randomUUID().toString();

        get(alice, TEMPLATES + "/" + nothing).expectStatus().isNotFound();
        put(alice, nothing, json("name", "X", "contentJson", doc()))
                .expectStatus()
                .isNotFound();
        delete(alice, nothing).expectStatus().isNotFound();
    }

    @Test
    void aUserWhoIsNotThereGets404FromEveryOperationThatNamesATemplate() {
        // Nothing here inserts a row, so no foreign key is at risk: the template just isn't found, like any other.
        String id = UUID.randomUUID().toString();
        String nobody = UUID.randomUUID().toString();

        client.get()
                .uri(TEMPLATES + "/" + id)
                .header(HEADER, nobody)
                .exchange()
                .expectStatus()
                .isNotFound();
        client.put()
                .uri(TEMPLATES + "/" + id)
                .header(HEADER, nobody)
                .contentType(MediaType.APPLICATION_JSON)
                .body(json("name", "X", "contentJson", doc()))
                .exchange()
                .expectStatus()
                .isNotFound();
        client.delete()
                .uri(TEMPLATES + "/" + id)
                .header(HEADER, nobody)
                .exchange()
                .expectStatus()
                .isNotFound();
    }

    @Test
    void anIdThatIsNotAUuidIs400() {
        User alice = aUser();

        get(alice, TEMPLATES + "/not-a-uuid")
                .expectStatus()
                .isBadRequest()
                .expectBody(String.class)
                .value(body -> {
                    assertThat(JsonPath.<String>read(body, "$.type"))
                            .isEqualTo("urn:memoirist:problem:malformed-request");
                    // "instance" is the request path, so only the detail is held to "nothing the client sent".
                    assertThat(JsonPath.<String>read(body, "$.detail")).doesNotContain("not-a-uuid");
                });
        delete(alice, "not-a-uuid").expectStatus().isBadRequest();
    }

    // PUT

    @Test
    void putReplacesTheNameAndTheWholeDocumentAndKeepsTheIdAndTheCreationTime() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Old name", "contentJson", doc("A", "B", "C")));
        Map<String, Object> before = row(id);
        OffsetDateTime updatedBefore = updatedAt(id);

        put(alice, id, json("name", "New name", "contentJson", RICH))
                .expectStatus()
                .isOk()
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
                .expectBody(Map.class)
                .value(body -> {
                    assertThat(body).containsEntry("id", id).containsEntry("name", "New name");
                    assertThat(body.get("contentJson")).isEqualTo(asMap(RICH));
                    // The answer carries the new updatedAt, not the one from before the write.
                    assertThat(Instant.parse(body.get("updatedAt").toString())).isAfter(updatedBefore.toInstant());
                });

        Map<String, Object> after = row(id);
        assertThat(after)
                .containsEntry("name", "New name")
                .containsEntry("created_at", before.get("created_at"))
                .containsEntry("user_id", alice.getId());
        assertThat(storedDocument(id))
                .as("the whole document, nothing of the old one")
                .isEqualTo(RICH);
        assertThat(updatedAt(id)).as("updated_at moves on").isAfter(updatedBefore);
        assertThat(countTemplates(alice)).isEqualTo(1);
    }

    @Test
    void putCanEmptyTheTemplateWithAnEmptyDocument() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Full", "contentJson", doc("A", "B")));

        put(alice, id, json("name", "Full", "contentJson", doc()))
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.contentJson.content.length()")
                .isEqualTo(1);

        assertThat(storedDocument(id)).isEqualTo(doc());
    }

    @Test
    void putTrimsTheNameAndLimitsJustLikePost() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Start", "contentJson", doc()));

        put(alice, id, json("name", "  Padded  ", "contentJson", doc("a")))
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.name")
                .isEqualTo("Padded");
        put(alice, id, json("name", "n".repeat(100), "contentJson", doc("a")))
                .expectStatus()
                .isOk();
        put(alice, id, json("name", "n".repeat(101), "contentJson", doc()))
                .expectStatus()
                .isBadRequest();
    }

    @Test
    void anIdInAPutBodyIsIgnoredBecauseThePathNamesTheTemplate() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Trip day", "contentJson", doc()));
        UUID other = UUID.randomUUID();

        put(alice, id, json("id", other.toString(), "name", "Renamed", "contentJson", doc()))
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.id")
                .isEqualTo(id);

        assertThat(countTemplates(alice)).isEqualTo(1);
        assertThat(row(id)).containsEntry("name", "Renamed");
    }

    @Test
    void aPutThatChangesNothingRunsNoUpdate() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Trip day", "contentJson", RICH));
        OffsetDateTime updatedBefore = updatedAt(id);

        // The stored jsonb comes back with its keys in another order; a JsonNode still compares equal by value.
        put(alice, id, json("name", "Trip day", "contentJson", RICH))
                .expectStatus()
                .isOk();

        assertThat(updatedAt(id)).isEqualTo(updatedBefore);
    }

    @Test
    void entriesThatStartedFromATemplateAreUnaffectedWhenTheTemplateIsChanged() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Trip day", "contentJson", doc("Where?", "Who?")));
        WeeklyLog week = weeks.save(Fixtures.week(alice.getId()));
        UUID entryId = anEntryUsing(alice, week, id, "Day one", null, null);
        Map<String, Object> before = entryRow(entryId);

        put(alice, id, json("name", "Renamed", "contentJson", doc("Completely", "Different", "Prompts")))
                .expectStatus()
                .isOk();

        // Every column of the entry is as it was, template_id included: it still names the (renamed) template.
        assertThat(entryRow(entryId)).isEqualTo(before);
        assertThat(entryRow(entryId)).containsEntry("template_id", UUID.fromString(id));
    }

    // DELETE

    @Test
    void deleteAnswers204AndTheTemplateIsGone() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Trip day", "contentJson", doc("A")));

        delete(alice, id).expectStatus().isNoContent().expectBody().isEmpty();

        get(alice, TEMPLATES + "/" + id).expectStatus().isNotFound();
        assertThat(countTemplates(alice)).isZero();
        // Deleting what is already gone is a 404, like any template that isn't there.
        delete(alice, id).expectStatus().isNotFound();
    }

    @Test
    void deleteTouchesOnlyTheNamedTemplate() {
        User alice = aUser();
        String keep = createTemplate(alice, json("name", "Keep", "contentJson", doc("A")));
        String drop = createTemplate(alice, json("name", "Drop", "contentJson", doc("B")));

        delete(alice, drop).expectStatus().isNoContent();

        get(alice, TEMPLATES)
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .value(body ->
                        assertThat(JsonPath.<List<String>>read(body, "$[*].id")).containsExactly(keep));
    }

    @Test
    void deletingATemplateLeavesEveryEntryThatUsedItAndOnlyEmptiesItsTemplateId() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Spiralling check-in", "contentJson", doc("What happened?")));
        WeeklyLog week = weeks.save(Fixtures.week(alice.getId()));
        Instant now = Instant.now();
        UUID open = anEntryUsing(alice, week, id, "An open entry", null, null);
        UUID sealed = anEntryUsing(alice, week, id, "A sealed Loot Drop", now.plus(365, ChronoUnit.DAYS), null);
        UUID inBin = anEntryUsing(alice, week, id, "Waiting in Recently deleted", null, now.minus(2, ChronoUnit.DAYS));

        // TODO(human) PRACTICE: Prove that deleting the template changes nothing in the three entries except their
        //   template_id, which becomes NULL, and that all three entries are still there. Note which of the three the
        //   app's own queries would hide.
        // Hint: The reference is the database's ON DELETE SET NULL, not code in TemplateService (D-06, D-30).
        // Hint: Use JdbcClient to read rows, because @SQLRestriction hides the Recently deleted one from JPA.
        // Hint: Take each row before the delete and compare the whole row after, with only template_id replaced.
        // Hint: Comparing whole rows also covers a column nobody thought of.
        // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
        Map<UUID, Map<String, Object>> before = new HashMap<>();
        for (UUID entry : List.of(open, sealed, inBin)) {
            before.put(entry, entryRow(entry));
            assertThat(before.get(entry)).containsEntry("template_id", UUID.fromString(id));
        }

        delete(alice, id).expectStatus().isNoContent();

        assertThat(countTemplates(alice)).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM entries WHERE user_id = :id")
                        .param("id", alice.getId())
                        .query(Long.class)
                        .single())
                .as("the entries are all still there")
                .isEqualTo(3);
        before.forEach((entry, row) -> {
            Map<String, Object> expected = new HashMap<>(row);
            expected.put("template_id", null);
            assertThat(entryRow(entry)).as("entry %s", entry).isEqualTo(expected);
        });
        // └── END ANSWER ▲ ──
    }

    // The routes

    @Test
    void thereIsNoPatchOnATemplateAndTheAllowHeaderSaysWhatThereIs() {
        User alice = aUser();
        String id = createTemplate(alice, json("name", "Trip day", "contentJson", doc()));

        client.patch()
                .uri(TEMPLATES + "/" + id)
                .header(HEADER, alice.getId().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .body(json("name", "X"))
                .exchange()
                .expectStatus()
                .isEqualTo(405)
                .expectHeader()
                .value(
                        "Allow",
                        allow -> assertThat(allow)
                                .contains("GET")
                                .contains("PUT")
                                .contains("DELETE"))
                .expectBody()
                .jsonPath("$.type")
                .isEqualTo("urn:memoirist:problem:method-not-allowed");
    }

    // The API description

    @Test
    void theApiDescriptionListsAllFiveOperationsUnderTheTemplatesTagWithTheirErrors() {
        client.get()
                .uri("/v3/api-docs")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .value(body -> {
                    for (String operation : List.of(
                            "$.paths['/api/v1/templates'].post",
                            "$.paths['/api/v1/templates'].get",
                            "$.paths['/api/v1/templates/{templateId}'].get",
                            "$.paths['/api/v1/templates/{templateId}'].put",
                            "$.paths['/api/v1/templates/{templateId}'].delete")) {
                        assertThat(JsonPath.<List<String>>read(body, operation + ".tags"))
                                .as(operation)
                                .containsExactly("Templates");
                    }
                    assertThat(responseCodes(body, "$.paths['/api/v1/templates'].post"))
                            .containsExactlyInAnyOrder("200", "201", "400", "404", "409", "413", "415");
                    assertThat(responseCodes(body, "$.paths['/api/v1/templates'].get"))
                            .containsExactlyInAnyOrder("200", "400");
                    assertThat(responseCodes(body, "$.paths['/api/v1/templates/{templateId}'].get"))
                            .containsExactlyInAnyOrder("200", "400", "404");
                    assertThat(responseCodes(body, "$.paths['/api/v1/templates/{templateId}'].put"))
                            .containsExactlyInAnyOrder("200", "400", "404", "413", "415");
                    assertThat(responseCodes(body, "$.paths['/api/v1/templates/{templateId}'].delete"))
                            .containsExactlyInAnyOrder("204", "400", "404");
                    // The limits written on the request records reach the schema, for the frontend's generated types.
                    assertThat(JsonPath.<Integer>read(
                                    body, "$.components.schemas.TemplateCreateRequest.properties.name.maxLength"))
                            .isEqualTo(100);
                    for (String request : List.of("TemplateCreateRequest", "TemplateUpdateRequest")) {
                        assertThat(JsonPath.<List<String>>read(body, "$.components.schemas." + request + ".required"))
                                .as(request)
                                .contains("name", "contentJson");
                    }
                    assertThat(JsonPath.<Map<String, Object>>read(
                                            body, "$.components.schemas.TemplateResponse.properties")
                                    .keySet())
                            .containsExactlyInAnyOrder("id", "name", "contentJson", "createdAt", "updatedAt");
                });
    }

    // Helpers

    private static Iterable<String> responseCodes(String apiDocs, String operation) {
        Map<String, Object> responses = JsonPath.read(apiDocs, operation + ".responses");
        return responses.keySet();
    }

    /** Saves a new user; the test's cleanup deletes it. */
    private User aUser() {
        User user = users.save(Fixtures.user());
        created.add(user.getId());
        return user;
    }

    /** A JSON object from alternating keys and values. A map, not {@code Map.of}, so a value may be null. */
    private static Map<String, Object> json(Object... keysAndValues) {
        Map<String, Object> body = new LinkedHashMap<>();
        for (int i = 0; i < keysAndValues.length; i += 2) {
            body.put((String) keysAndValues[i], keysAndValues[i + 1]);
        }
        return body;
    }

    /** A document of one level-2 heading per prompt, or one empty paragraph for none ({@link Fixtures#prompts}). */
    private static JsonNode doc(String... prompts) {
        return Fixtures.prompts(prompts);
    }

    private static JsonNode read(String json) {
        return JSON.readTree(json);
    }

    /** A document as the plain maps and lists that {@code expectBody(Map.class)} gives back. */
    private static Object asMap(JsonNode document) {
        return JSON.convertValue(document, Map.class);
    }

    /** POSTs a template that must be accepted, and returns its id. */
    private String createTemplate(User user, Map<String, Object> body) {
        return post(user, body)
                .expectStatus()
                .isCreated()
                .expectBody(Map.class)
                .returnResult()
                .getResponseBody()
                .get("id")
                .toString();
    }

    private Map<String, String> fieldErrorsOfPost(User user, Map<String, Object> body) {
        String text = post(user, body)
                .expectStatus()
                .isBadRequest()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
        assertThat(JsonPath.<String>read(text, "$.type")).isEqualTo("urn:memoirist:problem:validation-failed");
        return JsonPath.<Map<String, String>>read(text, "$.fieldErrors");
    }

    private RestTestClient.ResponseSpec post(User user, Map<String, Object> body) {
        return client.post()
                .uri(TEMPLATES)
                .header(HEADER, user.getId().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange();
    }

    private RestTestClient.ResponseSpec postRaw(User user, String json) {
        return client.post()
                .uri(TEMPLATES)
                .header(HEADER, user.getId().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .body(json)
                .exchange();
    }

    private RestTestClient.ResponseSpec get(User user, String uri) {
        return client.get().uri(uri).header(HEADER, user.getId().toString()).exchange();
    }

    private RestTestClient.ResponseSpec put(User user, String templateId, Map<String, Object> body) {
        return client.put()
                .uri(TEMPLATES + "/" + templateId)
                .header(HEADER, user.getId().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange();
    }

    private RestTestClient.ResponseSpec delete(User user, String templateId) {
        return client.delete()
                .uri(TEMPLATES + "/" + templateId)
                .header(HEADER, user.getId().toString())
                .exchange();
    }

    /**
     * An entry that started from the template, written straight to the database through the repository.
     * {@code unlockDate} makes it a sealed Loot Drop and {@code deletedAt} puts it in Recently deleted.
     */
    private UUID anEntryUsing(
            User user, WeeklyLog week, String templateId, String title, Instant unlockDate, Instant deletedAt) {
        Entry entry = new Entry(UUID.randomUUID(), user.getId(), week.getId(), week.getStartDate());
        entry.setTemplateId(UUID.fromString(templateId));
        entry.setTitle(title);
        entry.setContentText("Written from the template: " + title);
        entry.setUnlockDate(unlockDate);
        entry.setDeletedAt(deletedAt);
        return entries.save(entry).getId();
    }

    /** The whole row, read with SQL so that an entry in Recently deleted (hidden from JPA) is seen too. */
    private Map<String, Object> entryRow(UUID entryId) {
        return jdbc.sql("SELECT * FROM entries WHERE id = :id")
                .param("id", entryId)
                .query()
                .singleRow();
    }

    private Map<String, Object> row(String templateId) {
        return jdbc.sql("SELECT * FROM templates WHERE id = :id")
                .param("id", UUID.fromString(templateId))
                .query()
                .singleRow();
    }

    /** The stored {@code content_json} column, read with SQL to see what is really in the database. */
    private JsonNode storedDocument(String templateId) {
        return read(jdbc.sql("SELECT content_json::text FROM templates WHERE id = :id")
                .param("id", UUID.fromString(templateId))
                .query(String.class)
                .single());
    }

    private String onlyTemplateId(User user) {
        return jdbc.sql("SELECT id FROM templates WHERE user_id = :id")
                .param("id", user.getId())
                .query(UUID.class)
                .single()
                .toString();
    }

    private OffsetDateTime updatedAt(String templateId) {
        return jdbc.sql("SELECT updated_at FROM templates WHERE id = :id")
                .param("id", UUID.fromString(templateId))
                .query(OffsetDateTime.class)
                .single();
    }

    private OffsetDateTime createdAt(String templateId) {
        return jdbc.sql("SELECT created_at FROM templates WHERE id = :id")
                .param("id", UUID.fromString(templateId))
                .query(OffsetDateTime.class)
                .single();
    }

    private long countTemplates(User user) {
        return jdbc.sql("SELECT count(*) FROM templates WHERE user_id = :id")
                .param("id", user.getId())
                .query(Long.class)
                .single();
    }
}

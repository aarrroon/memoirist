package com.memoirist.template;

import static org.assertj.core.api.Assertions.assertThat;

import com.memoirist.Fixtures;
import com.memoirist.template.dto.TemplateCreateRequest;
import com.memoirist.template.dto.TemplateUpdateRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.NullNode;

/**
 * The rules written on the two Template request bodies, checked with a real Jakarta {@link Validator} and no Spring:
 * which field breaks which rule, and what the constructors clean up. What a document may hold (D-05) is not a rule on
 * the record: {@code TemplateService} checks it with an entry's rules, and {@code TemplateEndpointTest} covers that.
 *
 * <p>Each rule is checked on {@link TemplateCreateRequest} and {@link TemplateUpdateRequest} together, because the
 * contract says a {@code PUT} takes the same body as a {@code POST} without the {@code id}.
 */
class TemplateRequestValidationTest {

    private static final String SIZE_NAME = "size must be between 1 and 100";
    private static final String NOT_NULL = "must not be null";
    private static final JsonNode PROMPTS = Fixtures.prompts("Where did we go?", "Best moment");

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void startValidator() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void stopValidator() {
        factory.close();
    }

    /** Field name to message, like the {@code fieldErrors} object in a response. */
    private static TreeMap<String, String> violations(Object request) {
        return validator.validate(request).stream()
                .collect(Collectors.toMap(
                        violation -> violation.getPropertyPath().toString(),
                        ConstraintViolation::getMessage,
                        (a, b) -> a + "; " + b,
                        TreeMap::new));
    }

    /** The violations of the same fields as a create body and as an update body; they must agree. */
    private static TreeMap<String, String> violations(String name, JsonNode contentJson) {
        TreeMap<String, String> create = violations(new TemplateCreateRequest(null, name, contentJson));
        TreeMap<String, String> update = violations(new TemplateUpdateRequest(name, contentJson));
        assertThat(update).as("PUT breaks the same rules as POST").isEqualTo(create);
        return create;
    }

    // The happy path

    @Test
    void aNameAndADocumentAreValid() {
        assertThat(violations("Trip day", PROMPTS)).isEmpty();
    }

    @Test
    void anEmptyDocumentIsValid() {
        assertThat(violations("Blank page", Fixtures.prompts())).isEmpty();
    }

    // The name

    @Test
    void theNameIsRequired() {
        assertThat(violations(null, PROMPTS)).containsOnly(Map.entry("name", NOT_NULL));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "   ", "\t\n"})
    void aNameOfOnlySpacesIsTooShort(String name) {
        assertThat(violations(name, PROMPTS)).containsOnly(Map.entry("name", SIZE_NAME));
    }

    @Test
    void theNameIsStrippedAndThenMeasured() {
        assertThat(new TemplateCreateRequest(null, "  Trip day \n", PROMPTS).name())
                .isEqualTo("Trip day");
        assertThat(new TemplateUpdateRequest("  Trip day ", PROMPTS).name()).isEqualTo("Trip day");
        // 100 characters plus spaces on both sides is a 100-character name.
        assertThat(violations(" " + "n".repeat(100) + " ", PROMPTS)).isEmpty();
    }

    @Test
    void a100CharacterNameIsFineAndA101CharacterOneIsNot() {
        assertThat(violations("n".repeat(100), PROMPTS)).isEmpty();
        assertThat(violations("n".repeat(101), PROMPTS)).containsOnly(Map.entry("name", SIZE_NAME));
    }

    // The document

    @Test
    void theDocumentIsRequiredBecauseTheContractDoesNotMarkItOptional() {
        assertThat(violations("Trip day", null)).containsOnly(Map.entry("contentJson", NOT_NULL));
    }

    @Test
    void aJsonNullDocumentIsReportedLikeAMissingOne() {
        // Jackson gives a JsonNode field a NullNode for "contentJson": null, which @NotNull alone would let through.
        assertThat(new TemplateCreateRequest(null, "T", NullNode.getInstance()).contentJson())
                .isNull();
        assertThat(violations("Trip day", NullNode.getInstance())).containsOnly(Map.entry("contentJson", NOT_NULL));
    }

    @Test
    void theDocumentIsKeptExactlyAsSentWithNoStrippingInside() {
        JsonNode spaced = Fixtures.prompts("  Where?  ");

        assertThat(new TemplateCreateRequest(null, "T", spaced).contentJson()).isEqualTo(spaced);
        assertThat(new TemplateUpdateRequest("T", spaced).contentJson()).isEqualTo(spaced);
    }

    // Together

    @Test
    void everyWrongFieldIsReportedTogether() {
        assertThat(violations("", null)).containsOnly(Map.entry("name", SIZE_NAME), Map.entry("contentJson", NOT_NULL));
    }

    @Test
    void theMessagesNeverContainWhatTheClientSent() {
        String secret = "my-private-name-" + "x".repeat(200);

        String all = violations(secret, Fixtures.prompts(secret)).toString();

        assertThat(all).doesNotContain("my-private-name");
    }
}

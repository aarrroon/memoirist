package com.memoirist.db;

import static org.assertj.core.api.Assertions.assertThat;

import com.memoirist.Fixtures;
import com.memoirist.TestcontainersConfiguration;
import com.memoirist.entry.EntryContentValidator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * V5 (task 4.29, D-06) turns each template's list of prompts into a TipTap document. A schema test can't show that,
 * because by the time Spring starts every migration has run and no row was ever in the old shape. So this test runs
 * Flyway by hand, like {@code MigrationsTest}: up to V4, then it writes templates the way the app wrote them before
 * the change, then it runs the rest and reads what V5 made of them.
 *
 * <p>Flyway's {@code target} stops a migrate at a version: "A resolved migration whose version is greater than the
 * target is classified as ABOVE_TARGET, so it is not PENDING and is never executed by a migrate call" (Flyway docs,
 * through context7). A second Flyway object with no target then runs V5 alone.
 */
@Testcontainers
class TemplateContentMigrationTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(TestcontainersConfiguration.POSTGRES_IMAGE);

    @Test
    void eachPromptBecomesOneHeadingInOrderAndTheOldColumnIsGone() {
        String schema = "t_" + UUID.randomUUID().toString().replace("-", "");
        JdbcClient db = jdbc(schema);

        // TODO(human) PRACTICE: Prove V5 on rows made before it. Migrate an empty schema to V4 only, insert templates
        //   in the old shape (three prompts; none; a prompt of only spaces beside a real one), run the rest, then check
        //   each document, that it passes an entry's rules (D-05), and that subheadings is gone.
        // Hint: Flyway.configure()...target("4") stops before V5; a fresh Flyway with no target runs what is left.
        //   Write the old rows with SQL, not the Template entity: the entity already has V5's shape. Compare documents
        //   as JsonNode, because jsonb gives keys back in its own order.
        // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
        flyway(schema).target("4").load().migrate();
        UUID user = db.sql("INSERT INTO users (email) VALUES (:email) RETURNING id")
                .param("email", "v5-" + schema + "@example.com")
                .query(UUID.class)
                .single();
        UUID trip = oldTemplate(db, user, "Trip day", "[\"Where did we go?\", \"Best moment\", \"Food\"]");
        UUID blank = oldTemplate(db, user, "Blank page", "[]");
        UUID spaces = oldTemplate(db, user, "Odd", "[\"   \", \"What's \\\"next\\\"? 🙂\"]");

        int ran = flyway(schema).load().migrate().migrationsExecuted;

        assertThat(ran).as("only V5 was left to run").isEqualTo(1);
        assertThat(document(db, trip)).isEqualTo(Fixtures.prompts("Where did we go?", "Best moment", "Food"));
        assertThat(document(db, blank))
                .as("no prompts: the empty editor's document, one empty paragraph")
                .isEqualTo(Fixtures.prompts());
        assertThat(document(db, spaces))
                .as("a prompt of only spaces is left out, because a text node may not be empty")
                .isEqualTo(Fixtures.prompts("What's \"next\"? 🙂"));
        for (UUID id : List.of(trip, blank, spaces)) {
            // Throws if V5 made anything an entry's caption couldn't hold: choosing the template inserts it there.
            EntryContentValidator.validate(document(db, id));
        }
        assertThat(db.sql("SELECT column_name, is_nullable FROM information_schema.columns"
                                + " WHERE table_schema = :schema AND table_name = 'templates'"
                                + " AND column_name IN ('subheadings', 'content_json')")
                        .param("schema", schema)
                        .query()
                        .listOfRows())
                .containsExactly(Map.of("column_name", "content_json", "is_nullable", "NO"));
        // └── END ANSWER ▲ ──
    }

    @Test
    void aTemplateMadeAfterV5WithoutADocumentGetsTheEmptyOne() {
        String schema = "t_" + UUID.randomUUID().toString().replace("-", "");
        JdbcClient db = jdbc(schema);
        flyway(schema).load().migrate();
        UUID user = db.sql("INSERT INTO users (email) VALUES (:email) RETURNING id")
                .param("email", "v5-" + schema + "@example.com")
                .query(UUID.class)
                .single();

        UUID id = db.sql("INSERT INTO templates (user_id, name) VALUES (:user, 'Raw') RETURNING id")
                .param("user", user)
                .query(UUID.class)
                .single();

        assertThat(document(db, id)).isEqualTo(Fixtures.prompts());
    }

    /** A template as V1 to V4 stored it: a name and a JSON array of prompts. */
    private static UUID oldTemplate(JdbcClient db, UUID user, String name, String subheadings) {
        return db.sql("INSERT INTO templates (user_id, name, subheadings) VALUES (:user, :name, CAST(:subheadings AS"
                        + " jsonb)) RETURNING id")
                .param("user", user)
                .param("name", name)
                .param("subheadings", subheadings)
                .query(UUID.class)
                .single();
    }

    private static JsonNode document(JdbcClient db, UUID templateId) {
        return JSON.readTree(db.sql("SELECT content_json::text FROM templates WHERE id = :id")
                .param("id", templateId)
                .query(String.class)
                .single());
    }

    /** Flyway pointed at one schema, with the versioned migrations only (no dev seed). */
    private static FluentConfiguration flyway(String schema) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .schemas(schema)
                .locations("classpath:db/migration");
    }

    /** A client whose unqualified table names resolve in the given schema (what the app's search_path does). */
    private static JdbcClient jdbc(String schema) {
        DriverManagerDataSource dataSource =
                new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        dataSource.setSchema(schema);
        return JdbcClient.create(dataSource);
    }
}

package com.memoirist.template;

import com.memoirist.common.NameCollation;
import com.memoirist.common.TimestampedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.Comparator;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import tools.jackson.databind.JsonNode;

/**
 * A named piece of rich text that a new entry can start from (D-06, task 4.29): its headings are the prompts, and it
 * may hold lists, bold and links too.
 */
@Entity
@Table(name = "templates")
public class Template extends TimestampedEntity {

    /** The longest name, in characters (API_CONTRACT, Templates). The column is {@code VARCHAR(100)}. */
    public static final int MAX_NAME_LENGTH = 100;

    /**
     * The order templates are listed in: by name, ignoring case and accents ({@link NameCollation}). Names that look
     * the same come in the order of their exact spelling, then oldest first, then by id, so a list never depends on the
     * order the database happened to return rows in. The sort happens in Java because the database's order depends on
     * the collation Postgres was created with, which differs between a laptop, a CI container and a hosted database.
     */
    public static final Comparator<Template> BY_NAME = Comparator.comparing(
                    Template::getName, NameCollation.BASE_LETTERS_ORDER)
            .thenComparing(Template::getName)
            .thenComparing(Template::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Template::getId);

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "name", nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    /**
     * A TipTap document (D-05), checked by the service with the same rules as an entry's caption before it gets here.
     * Never {@code null}: a template with no words is a document with one empty paragraph.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "content_json", nullable = false)
    private JsonNode contentJson;

    protected Template() {}

    public Template(UUID id, UUID userId, String name, JsonNode contentJson) {
        super(id);
        this.userId = userId;
        this.name = name;
        this.contentJson = contentJson;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    /** The stored document. Treat it as read-only: a change goes through {@link #setContentJson}, a whole new one. */
    public JsonNode getContentJson() {
        return contentJson;
    }

    /** Replaces the whole document (a {@code PUT} is a full replace). */
    public void setContentJson(JsonNode contentJson) {
        this.contentJson = contentJson;
    }
}

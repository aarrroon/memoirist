package com.memoirist.template.dto;

import tools.jackson.databind.JsonNode;

/** How the fields of a Template request are cleaned, shared by the create and update records. */
final class TemplateText {

    private TemplateText() {}

    /** Stripped of spaces at both ends. {@code null} stays {@code null}, so validation can report it. */
    static String name(String name) {
        return name == null ? null : name.strip();
    }

    /**
     * A document that is missing and one that is JSON {@code null} both come out as {@code null}, so {@code @NotNull}
     * reports them the same way (Jackson hands a JSON {@code null} to a {@link JsonNode} field as a {@code NullNode},
     * which is not a Java {@code null}). What is inside the document is the service's check (D-05).
     */
    static JsonNode content(JsonNode contentJson) {
        return contentJson == null || contentJson.isNull() ? null : contentJson;
    }
}

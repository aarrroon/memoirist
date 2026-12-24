package com.memoirist.template.dto;

import com.memoirist.template.Template;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

/**
 * The body of {@code PUT /api/v1/templates/{templateId}}: the same as {@link TemplateCreateRequest} without the
 * {@code id}, because the path names the template. A {@code PUT} replaces the whole template, which is why
 * {@code contentJson} is required here too: leaving it out must not quietly empty the template.
 *
 * @param name 1 to {@value Template#MAX_NAME_LENGTH} characters once stripped
 * @param contentJson a TipTap document (task 4.29), checked by the service with an entry's rules (D-05)
 */
public record TemplateUpdateRequest(
        @NotNull @Size(min = 1, max = Template.MAX_NAME_LENGTH)
        String name,

        @NotNull JsonNode contentJson) {

    public TemplateUpdateRequest {
        name = TemplateText.name(name);
        contentJson = TemplateText.content(contentJson);
    }
}

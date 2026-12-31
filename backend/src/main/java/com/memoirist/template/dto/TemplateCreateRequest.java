package com.memoirist.template.dto;

import com.memoirist.template.Template;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * The body of {@code POST /api/v1/templates} (API_CONTRACT, Templates). {@code id} is the client's own UUID, so a retry
 * of the same request finds the template it already made (D-12); leave it out and the server picks one.
 *
 * <p>The name is cleaned in the constructor, before it is validated: it loses the spaces at both ends, so a name of
 * only spaces is empty and fails its length rule. {@code contentJson} is required, because the contract does not mark
 * it optional: a template with no words is sent as an empty document, never as a missing field. What a document may
 * hold, and its size, are checked in {@code TemplateService} with an entry's rules (D-05), after these.
 *
 * @param name 1 to {@value Template#MAX_NAME_LENGTH} characters once stripped
 * @param contentJson a TipTap document (task 4.29): its headings are the prompts
 */
public record TemplateCreateRequest(
        UUID id,

        @NotNull @Size(min = 1, max = Template.MAX_NAME_LENGTH)
        String name,

        @NotNull JsonNode contentJson) {

    public TemplateCreateRequest {
        name = TemplateText.name(name);
        contentJson = TemplateText.content(contentJson);
    }
}

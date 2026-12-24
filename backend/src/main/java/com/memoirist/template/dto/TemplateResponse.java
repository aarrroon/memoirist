package com.memoirist.template.dto;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * A template as the API shows it (API_CONTRACT, Templates). There is no {@code userId}: whose it is is never sent.
 *
 * @param contentJson the TipTap document as stored (task 4.29); never {@code null}, an empty document for a template
 *     with no words
 */
public record TemplateResponse(UUID id, String name, JsonNode contentJson, Instant createdAt, Instant updatedAt) {}

import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/react';
import { api } from './client';
import { unwrap } from './problem';
import { queryKeys } from './queryKeys';
import type { components } from './schema';

export type Template = components['schemas']['TemplateResponse'];

// The user's templates, by name (D-06). Capture's template chip reads them (task 4.6); the Templates screen and
// the starter gallery are task 4.9.
export const templatesQuery = () =>
  queryOptions({
    queryKey: queryKeys.templates(),
    queryFn: async ({ signal }) => unwrap(await api.GET('/api/v1/templates', { signal })),
  });

export function useTemplates() {
  return useQuery(templatesQuery());
}

/**
 * What the template form edits: a name and a TipTap document whose headings are the prompts (D-06, task 4.29). The
 * form tidies the document before it gets here (templateForSave in lib/templateDoc.ts).
 */
export interface TemplateFields {
  name: string;
  contentJson: JSONContent;
}

function templateBody(fields: TemplateFields) {
  return {
    name: fields.name.trim(),
    // The generator types a document as an empty object (TipTapDocument); what it may hold is the server's check, the
    // same as an entry's caption (D-05).
    contentJson: fields.contentJson as Template['contentJson'],
  };
}

// Task 4.9. Editing or deleting a template never changes an entry (D-06), so only the templates list refetches.
function useInvalidateTemplates() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.templates() });
}

/** Creates a template, or adds a starter's copy from the gallery with the same POST (D-06). */
export function useCreateTemplate() {
  const invalidate = useInvalidateTemplates();
  return useMutation({
    mutationFn: async (fields: TemplateFields) =>
      unwrap(
        await api.POST('/api/v1/templates', {
          body: { id: crypto.randomUUID(), ...templateBody(fields) },
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateTemplate(templateId: string) {
  const invalidate = useInvalidateTemplates();
  return useMutation({
    // PUT is a full replace: the name and the whole document go every time.
    mutationFn: async (fields: TemplateFields) =>
      unwrap(
        await api.PUT('/api/v1/templates/{templateId}', {
          params: { path: { templateId } },
          body: templateBody(fields),
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useDeleteTemplate() {
  const invalidate = useInvalidateTemplates();
  return useMutation({
    mutationFn: async (templateId: string) =>
      unwrap(
        await api.DELETE('/api/v1/templates/{templateId}', { params: { path: { templateId } } }),
      ),
    onSuccess: invalidate,
  });
}

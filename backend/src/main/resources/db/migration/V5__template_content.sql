-- Task 4.29 (the UX run's decision 63, D-06): a template becomes rich text. It is a small TipTap document, written in
-- the same editor as an entry and validated by the same rules (D-05), instead of a list of plain-text prompts.
--
-- Each template's prompts are carried over as one level-2 heading each, in their order: the level the editor's
-- Heading button makes, and the level capture used when it inserted a prompt. A prompt of only spaces is left out,
-- because a text node may not be empty. A template with no prompts becomes the document an empty editor gives, one
-- empty paragraph, so the editor can open it.
--
-- Three steps in one file, because the table already has rows: add the column nullable, fill it, then make it NOT NULL
-- (new-migration skill). The old column goes last, in the same transaction, so a failure leaves V4's table untouched.
ALTER TABLE templates ADD COLUMN content_json JSONB;

UPDATE templates t
SET content_json = jsonb_build_object(
        'type', 'doc',
        'content', COALESCE(
            (
                SELECT jsonb_agg(
                           jsonb_build_object(
                               'type', 'heading',
                               'attrs', jsonb_build_object('level', 2),
                               'content', jsonb_build_array(
                                   jsonb_build_object('type', 'text', 'text', prompt.text)
                               )
                           )
                           ORDER BY prompt.position
                       )
                FROM jsonb_array_elements_text(t.subheadings) WITH ORDINALITY AS prompt (text, position)
                WHERE btrim(prompt.text) <> ''
            ),
            jsonb_build_array(jsonb_build_object('type', 'paragraph'))
        )
    );

-- The default is that empty document, as subheadings' default was the empty list: a row made without one (raw SQL in a
-- test) is a template with no words, never a NULL. The app always sends a document.
ALTER TABLE templates
    ALTER COLUMN content_json SET DEFAULT '{"type": "doc", "content": [{"type": "paragraph"}]}'::jsonb,
    ALTER COLUMN content_json SET NOT NULL,
    ADD CONSTRAINT chk_templates_content_doc CHECK (
        jsonb_typeof(content_json) = 'object' AND content_json ->> 'type' = 'doc'
    );

ALTER TABLE templates
    DROP CONSTRAINT chk_templates_subheadings_array,
    DROP COLUMN subheadings;

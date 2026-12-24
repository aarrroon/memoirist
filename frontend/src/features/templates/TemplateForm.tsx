import type { JSONContent } from '@tiptap/react';
import { useId, useState, type ReactNode } from 'react';
import { ApiProblem, problemMessage } from '../../api/problem';
import {
  useCreateTemplate,
  useDeleteTemplate,
  useUpdateTemplate,
  type Template,
  type TemplateFields,
} from '../../api/templates';
import { Field, FormDialog } from '../../components/FormDialog';
import { Button } from '../../components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../../components/ui/dialog';
import { useOpening } from '../../lib/dialog';
import { PROMPT_LEVEL, templateForSave } from '../../lib/templateDoc';
import { EntryEditor } from '../capture/Editor';
import { useEntryEditor } from '../capture/editorSetup';

const NAME_ERROR = 'Give the template a name of at most 100 characters.';
const TEXT_ERROR = 'Something in the text can’t be saved.';
const TOO_LONG = 'This template is too long to save. Shorten the text.';

/** A new template opens on one empty prompt, so the first words typed are a heading (the form used to show one row). */
const NEW_TEMPLATE: JSONContent = {
  type: 'doc',
  content: [{ type: 'heading', attrs: { level: PROMPT_LEVEL } }],
};

/**
 * New template, or a template of the user's (task 4.9, D-06): a name and rich text, written in capture's editor since
 * task 4.29 (headings, lists, bold, italic, links). Its headings are the prompts. Choosing it in Write puts the text
 * in above what is written, and prompts left empty go when the entry is saved. Editing or deleting a template never
 * changes an entry that used it.
 */
export function TemplateForm({
  template,
  open,
  onOpenChange,
}: {
  template?: Template;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return template ? (
    <EditTemplate template={template} open={open} onOpenChange={onOpenChange} />
  ) : (
    <NewTemplate open={open} onOpenChange={onOpenChange} />
  );
}

function NewTemplate({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const create = useCreateTemplate();
  // Remade on each opening, never on a close, so it fades out (lib/dialog.ts, DESIGN.md §7).
  const opening = useOpening(open);
  return (
    <TemplateFieldsDialog
      key={opening}
      title="New template"
      open={open}
      onOpenChange={onOpenChange}
      mutation={create}
    />
  );
}

function EditTemplate({
  template,
  open,
  onOpenChange,
}: {
  template: Template;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateTemplate(template.id);
  const remove = useDeleteTemplate();
  const [asking, setAsking] = useState(false);
  const opening = useOpening(open);
  return (
    <>
      <TemplateFieldsDialog
        key={opening}
        title="Edit template"
        template={template}
        open={open}
        onOpenChange={onOpenChange}
        mutation={update}
        extra={
          <Button variant="quiet" tone="danger" onClick={() => setAsking(true)}>
            Delete
          </Button>
        }
      />
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogTitle className="font-display text-title">
            Delete this template?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-body">
            Entries you wrote with it keep everything in them.
          </AlertDialogDescription>
          {remove.isError && (
            <p role="alert" className="text-small text-danger">
              {problemMessage(remove.error)}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <AlertDialogCancel asChild>
              <Button variant="quiet">Keep it</Button>
            </AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={(event) => {
                  event.preventDefault();
                  remove.mutate(template.id, {
                    onSuccess: () => {
                      setAsking(false);
                      onOpenChange(false);
                    },
                  });
                }}
              >
                Delete template
              </Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function TemplateFieldsDialog({
  title,
  template,
  open,
  onOpenChange,
  mutation,
  extra,
}: {
  title: string;
  template?: Template;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mutation: ReturnType<typeof useCreateTemplate>;
  extra?: ReactNode;
}) {
  const [name, setName] = useState(template?.name ?? '');
  const [nameError, setNameError] = useState<string>();
  const [textError, setTextError] = useState<string>();
  // Capture's editor (task 4.29, decision 63): the same toolbar and the same allow-list as an entry (D-05), so a
  // template holds exactly what an entry can. The editor keeps its own document; it is read on Save.
  const editor = useEntryEditor(
    template ? template.contentJson : NEW_TEMPLATE,
    () => setTextError(undefined),
    'Template text',
    true,
  );
  const labelId = useId();
  const hintId = useId();

  const submit = () => {
    const badName = name.trim().length === 0 || name.trim().length > 100;
    setNameError(badName ? NAME_ERROR : undefined);
    setTextError(undefined);
    if (badName) return;
    const fields: TemplateFields = { name, contentJson: templateForSave(editor.getJSON()) };
    mutation.mutate(fields, {
      onSuccess: () => onOpenChange(false),
      onError: (error) => {
        if (!(error instanceof ApiProblem)) return;
        if (error.kind === 'payload-too-large') setTextError(TOO_LONG);
        if (!error.fieldErrors) return;
        const keys = Object.keys(error.fieldErrors);
        if (keys.includes('name')) setNameError(NAME_ERROR);
        if (keys.includes('contentJson')) setTextError(TEXT_ERROR);
      },
    });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      onSubmit={submit}
      pending={mutation.isPending}
      error={mutation.isError && !nameError && !textError ? problemMessage(mutation.error) : null}
      extra={extra}
    >
      <Field
        label="Name"
        value={name}
        onChange={setName}
        maxLength={100}
        autoComplete="off"
        error={nameError}
      />
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={hintId}
        className="flex flex-col gap-2"
      >
        <p id={labelId} className="text-small font-strong">
          Text
        </p>
        <EntryEditor editor={editor} error={textError} hint="A prompt, like Best moment" />
        <p id={hintId} className="text-small text-ink-2">
          Each heading is a prompt. In an entry, a prompt left empty goes when you save.
        </p>
      </div>
    </FormDialog>
  );
}

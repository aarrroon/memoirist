import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { problemMessage } from '../../api/problem';
import { useCreateTemplate, useTemplates, type Template } from '../../api/templates';
import { ListLoading, LoadError } from '../../components/LoadState';
import { Page } from '../../components/Page';
import { Button } from '../../components/ui/button';
import { useDialog } from '../../lib/dialog';
import { startersToOffer } from './starters';
import { TemplateForm } from './TemplateForm';

// Templates, at /templates (DESIGN.md §6 `#templates`, D-06, task 4.9): the user's own, each opening its form, then
// the starter gallery, where Add makes an editable copy in one tap. A row is a link-like button, not a box: a
// hairline between rows and a chevron (DESIGN.md §4 Controls).
export function TemplatesPage() {
  const templates = useTemplates();
  const [creating, setCreating] = useState(false);
  // A template's form stays in the page while it fades out (lib/dialog.ts, DESIGN.md §7).
  const editing = useDialog<Template>();
  return (
    <Page
      title="Templates"
      action={
        <Button onClick={() => setCreating(true)}>
          <Plus size={20} aria-hidden />
          New
        </Button>
      }
    >
      {templates.isPending ? (
        <ListLoading label="Opening your templates…" />
      ) : templates.isError ? (
        <LoadError error={templates.error} onRetry={() => void templates.refetch()} />
      ) : (
        <div className="flex flex-col gap-8">
          <section aria-labelledby="templates-yours" className="flex flex-col gap-4">
            <h2 id="templates-yours" className="font-display text-title">
              Yours
            </h2>
            {templates.data.length === 0 ? (
              <p className="text-body text-ink-2">
                A template gives an entry its prompts. Make one, or add one from the gallery below.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-line border-y border-line">
                {templates.data.map((template) => (
                  <li key={template.id}>
                    <button
                      type="button"
                      onClick={() => editing.show(template)}
                      className="flex min-h-14 w-full items-center gap-4 py-3 text-left"
                    >
                      <TemplateText name={template.name} prompts={template.subheadings} />
                      <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-2" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <StarterGallery own={templates.data} />
        </div>
      )}
      <TemplateForm open={creating} onOpenChange={setCreating} />
      {editing.subject && (
        <TemplateForm
          key={editing.key}
          template={editing.subject}
          open={editing.open}
          onOpenChange={(open) => {
            if (!open) editing.hide();
          }}
        />
      )}
    </Page>
  );
}

function TemplateText({ name, prompts }: { name: string; prompts: readonly string[] }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-body font-strong">{name}</span>
      <span className="text-small text-ink-2">
        {prompts.length > 0 ? prompts.join(' · ') : 'No prompts'}
      </span>
    </span>
  );
}

/** The starters the user hasn't added yet (D-06), each with Add. */
function StarterGallery({ own }: { own: readonly Template[] }) {
  const create = useCreateTemplate();
  const [added, setAdded] = useState<{ name: string; key: number } | null>(null);
  // Add takes its row, and itself, off the gallery: focus goes to the line that says where the template went, not
  // to <body> (task 4.23, UX-01, decision 15).
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (added) line.current?.focus({ preventScroll: true });
  }, [added]);
  const offer = startersToOffer(own);
  return (
    <section aria-labelledby="templates-starters" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h2 id="templates-starters" className="font-display text-title">
          Starter gallery
        </h2>
        <p className="text-body text-ink-2">Add a copy, then change it however you like.</p>
      </div>
      <p
        role="status"
        ref={line}
        tabIndex={-1}
        className="text-small text-ink-2 outline-none empty:hidden"
      >
        {added && (
          <span key={added.key} className="animate-fade-in">
            {added.name} is in your templates now.
          </span>
        )}
      </p>
      {create.isError && (
        <p role="alert" className="text-small text-danger">
          {problemMessage(create.error)}
        </p>
      )}
      {offer.length === 0 ? (
        <p className="text-body text-ink-2">
          You have every starter. Change them however you like.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {offer.map((starter) => (
            <li key={starter.name} className="flex min-h-14 items-center gap-4 py-3">
              <TemplateText name={starter.name} prompts={starter.subheadings} />
              <Button
                aria-label={`Add ${starter.name}`}
                disabled={create.isPending}
                onClick={() =>
                  create.mutate(starter, {
                    onSuccess: (template) =>
                      setAdded((now) => ({ name: template.name, key: (now?.key ?? 0) + 1 })),
                  })
                }
                className="shrink-0"
              >
                Add
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

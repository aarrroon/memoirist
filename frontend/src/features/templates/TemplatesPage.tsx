import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { problemMessage } from '../../api/problem';
import { useCreateTemplate, useTemplates, type Template } from '../../api/templates';
import { ListLoading, LoadError } from '../../components/LoadState';
import { Page } from '../../components/Page';
import { Button } from '../../components/ui/button';
import { cn } from '../../lib/cn';
import { useDialog } from '../../lib/dialog';
import { templateSummary } from '../../lib/templateDoc';
import { useOutline } from '../../lib/useDelayed';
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
  useOpenFromLink(templates.data, editing.show, setCreating);
  // Task 4.25 (REVIEW.md #32, #34): the one *Can't reach memoirist* block, and the list fades in over its outline,
  // only if the outline was drawn, as on every other list screen.
  const outline = useOutline(templates.isPending);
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
        <ListLoading label="Opening your templates…" show={outline.show} />
      ) : templates.isError ? (
        <LoadError error={templates.error} />
      ) : (
        <div className={cn('flex flex-col gap-8', outline.reveal)}>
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
                      <TemplateText name={template.name} content={template.contentJson} />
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

/**
 * `?template=<id>` (or `new`) opens that template's form from a link (task 4.29), as `?write=entry` opens capture: the
 * design check can only load a URL. The parameter goes at once, so Back doesn't open the form again.
 */
function useOpenFromLink(
  own: readonly Template[] | undefined,
  show: (template: Template) => void,
  setCreating: (creating: boolean) => void,
) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('template');
  useEffect(() => {
    if (!asked || !own) return;
    const found = own.find((template) => template.id === asked);
    if (found) show(found);
    else if (asked === 'new') setCreating(true);
    setParams(
      (current) => {
        current.delete('template');
        return current;
      },
      { replace: true },
    );
  }, [asked, own, show, setCreating, setParams]);
}

// Task 4.29: a template is rich text, so its row says its prompts (its headings), or the start of its words when it
// has none, in at most two lines.
function TemplateText({ name, content }: { name: string; content: unknown }) {
  const summary = templateSummary(content);
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-body font-strong">{name}</span>
      <span className="line-clamp-2 text-small text-ink-2">{summary || 'No prompts'}</span>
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
              <TemplateText name={starter.name} content={starter.contentJson} />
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

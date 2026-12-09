import { useDeferredValue, useState } from "react";
import { Code2, Eye, FileCode2, Plus, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { isApiError } from "@/api/client";
import { keys, staleTimes } from "@/api/keys";
import { useCvTemplates } from "@/api/queries";
import type { CvTemplateSummary } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Field } from "@/components/shared/Field";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CV_SAMPLE, fillSample } from "./tenant";

/**
 * CV templates of one tenant (spec 6.13 Settings: view and preview; 6.14 Tenant page: create and delete).
 * Previews render in a sandboxed iframe with sample data, so template scripts never run.
 */
export function CvTemplates({ manpowerId, tenantName }: { manpowerId: string; tenantName?: string | null }) {
  const can = useCan();
  const manage = can("cvTemplate.manage");
  const list = useCvTemplates(manpowerId);
  const [previewing, setPreviewing] = useState<CvTemplateSummary | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<CvTemplateSummary | null>(null);
  const qc = useQueryClient();

  const remove = useMutation({
    mutationFn: (t: CvTemplateSummary) => ep.manpowers.deleteCvTemplate(manpowerId, t.cv_id),
    onSuccess: (_r, t) => {
      void qc.invalidateQueries({ queryKey: keys.cvTemplates(manpowerId) });
      toast.success(`${t.cv_name} deleted`);
    },
  });

  const templates = [...(list.data ?? [])].sort((a, b) => a.cv_name.localeCompare(b.cv_name));

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 className="text-[15px] font-semibold">CV templates</h2>
          <p className="text-sm text-muted-foreground">{manage ? "Formats used when building applicant CVs." : "Formats your team can build applicant CVs with. Managed by Bluekup."}</p>
        </div>
        {manage && (
          <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
            <Plus /> New template
          </Button>
        )}
      </div>
      {list.isLoading ? (
        <ul aria-busy="true" aria-label="Loading templates">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center justify-between border-b px-5 py-3.5 last:border-0">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-20" />
            </li>
          ))}
        </ul>
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} compact />
      ) : !templates.length ? (
        <EmptyState
          compact
          icon={<FileCode2 />}
          title="No CV templates yet"
          description={manage ? `Add the first format for ${tenantName || "this tenant"}.` : "The Bluekup team adds templates for your agency."}
        >
          {manage && (
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
              <Plus /> New template
            </Button>
          )}
        </EmptyState>
      ) : (
        <ul aria-label="CV templates">
          {templates.map((t) => (
            <li key={t.cv_id} className="flex items-center gap-3 border-b px-5 py-2.5 last:border-0">
              <FileCode2 className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{t.cv_name}</p>
                <p className="text-xs text-muted-foreground">Added {formatDate(t.created_at)}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setPreviewing(t)} aria-label={`Preview ${t.cv_name}`}>
                <Eye /> <span className="max-sm:sr-only">Preview</span>
              </Button>
              {manage && (
                <Button variant="destructive-ghost" size="icon-sm" aria-label={`Delete ${t.cv_name}`} onClick={() => setDeleting(t)}>
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <PreviewDialog manpowerId={manpowerId} template={previewing} onClose={() => setPreviewing(null)} />
      {manage && <CreateDialog manpowerId={manpowerId} open={creating} onOpenChange={setCreating} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.cv_name ?? "template"}?`}
        description="Users can no longer build CVs with it. CVs already downloaded are not affected."
        onConfirm={() => deleting && remove.mutateAsync(deleting)}
      />
    </Card>
  );
}

function Frame({ html, title, className }: { html: string; title: string; className?: string }) {
  // No allow-scripts: template scripts never run.
  return <iframe title={title} sandbox="" srcDoc={html} className={cn("h-full w-full rounded-md bg-white shadow-soft", className)} />;
}

function PreviewDialog({ manpowerId, template, onClose }: { manpowerId: string; template: CvTemplateSummary | null; onClose: () => void }) {
  const [source, setSource] = useState(false);
  const q = useQuery({
    queryKey: [...keys.cvTemplates(manpowerId), template?.cv_id],
    queryFn: () => ep.manpowers.cvTemplate(manpowerId, template!.cv_id),
    enabled: Boolean(template),
    staleTime: staleTimes.cvTemplates,
  });
  return (
    <Dialog open={Boolean(template)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[90dvh] max-w-4xl flex-col gap-0 p-0" hideClose>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
          <div className="min-w-0">
            <DialogTitle className="truncate text-base font-semibold">{template?.cv_name}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">Preview with sample applicant data</DialogDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant={source ? "subtle" : "ghost"} aria-pressed={source} onClick={() => setSource((s) => !s)} disabled={!q.data}>
              <Code2 /> HTML
            </Button>
            <Button size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 bg-muted p-4">
          {q.isLoading ? (
            <Skeleton className="mx-auto h-full max-w-[800px] rounded-md bg-card" />
          ) : q.error ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : source ? (
            <pre className="h-full overflow-auto rounded-md border bg-card p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">{q.data?.template_format}</pre>
          ) : (
            <Frame title={`${template?.cv_name} preview`} html={fillSample(q.data?.template_format ?? "")} className="mx-auto max-w-[860px]" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const STARTER = `<div style="font-family: Arial, sans-serif; max-width: 720px; margin: 24px auto;">
  <h1 style="margin: 0;">{name}</h1>
  <p style="color: #555;">{position} · {nationality}</p>
  <table style="width: 100%; border-collapse: collapse;">
    <tr><td>Passport</td><td>{pp_number}</td></tr>
    <tr><td>Date of birth</td><td>{dob}</td></tr>
    <tr><td>Phone</td><td>{phone}</td></tr>
  </table>
</div>`;

function CreateDialog({ manpowerId, open, onOpenChange }: { manpowerId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState("");
  const [html, setHtml] = useState(STARTER);
  const [touched, setTouched] = useState(false);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [discard, setDiscard] = useState(false);
  const deferred = useDeferredValue(html);
  const qc = useQueryClient();
  const nameError = touched && !name.trim() ? "Name is required" : undefined;
  const htmlError = touched && !html.trim() ? "Template HTML is required" : undefined;
  const dirty = Boolean(name.trim()) || html !== STARTER;

  const reset = () => {
    setName("");
    setHtml(STARTER);
    setTouched(false);
    setTab("edit");
  };
  const create = useMutation({
    meta: { silentError: true },
    mutationFn: () => ep.manpowers.createCvTemplate(manpowerId, { cv_name: name.trim(), template_format: html }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.cvTemplates(manpowerId) });
      toast.success(`${name.trim()} added`);
      reset();
      onOpenChange(false);
    },
    onError: (e) => toast.error(isApiError(e) ? e.message : "Could not save the template. Try again."),
  });
  const close = () => {
    if (create.isPending) return;
    if (dirty) return setDiscard(true);
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="flex h-[92dvh] max-w-6xl flex-col gap-0 p-0" hideClose>
        <form
          className="flex min-h-0 flex-1 flex-col"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (name.trim() && html.trim()) create.mutate();
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
            <div>
              <DialogTitle className="text-base font-semibold">New CV template</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">HTML with placeholders such as {"{name}"}. The preview uses sample data.</DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={close} disabled={create.isPending}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={create.isPending}>
                Save template
              </Button>
            </div>
          </div>
          <div className="border-b px-5 py-3">
            <Field label="Name" required error={nameError} className="max-w-md">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gulf client format" autoFocus />
            </Field>
          </div>
          {/* Small screens: switch between editor and preview. Large screens: side by side. */}
          <div className="flex gap-1 border-b px-5 py-2 lg:hidden" role="tablist" aria-label="Editor view">
            {(["edit", "preview"] as const).map((t) => (
              <Button key={t} type="button" role="tab" aria-selected={tab === t} size="sm" variant={tab === t ? "subtle" : "ghost"} onClick={() => setTab(t)}>
                {t === "edit" ? "HTML" : "Preview"}
              </Button>
            ))}
          </div>
          <div className="grid min-h-0 flex-1 lg:grid-cols-2">
            <div className={cn("flex min-h-0 flex-col p-4 lg:border-r", tab !== "edit" && "max-lg:hidden")}>
              <label htmlFor="cv-html" className="sr-only">
                Template HTML
              </label>
              <Textarea
                id="cv-html"
                value={html}
                onChange={(e) => setHtml(e.target.value)}
                spellCheck={false}
                aria-invalid={htmlError ? true : undefined}
                className="min-h-0 flex-1 resize-none font-mono text-xs leading-relaxed"
              />
              {htmlError && <p className="mt-1 text-xs text-destructive">{htmlError}</p>}
              <details className="mt-3 text-xs text-muted-foreground">
                <summary className="cursor-pointer select-none">Sample placeholders</summary>
                <p className="mt-2 font-mono leading-relaxed">
                  {Object.keys(CV_SAMPLE)
                    .map((k) => `{${k}}`)
                    .join(" ")}
                </p>
                <p className="mt-1">The placeholders the server fills are set by the CV service. Unknown ones show highlighted here.</p>
              </details>
            </div>
            <div className={cn("min-h-0 bg-muted p-4", tab !== "preview" && "max-lg:hidden")}>
              <Frame title="Template preview" html={fillSample(deferred)} />
            </div>
          </div>
        </form>
        <ConfirmDialog
          open={discard}
          onOpenChange={setDiscard}
          title="Discard this template?"
          description="What you typed is lost."
          confirmLabel="Discard"
          onConfirm={() => {
            reset();
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

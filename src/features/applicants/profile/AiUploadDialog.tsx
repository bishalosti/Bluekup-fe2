import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, ShieldAlert, Sparkles, Upload } from "lucide-react";
import { isApiError } from "@/api/client";
import { keys } from "@/api/keys";
import type { ApplicantDetail, DocumentUploadResult } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Combobox } from "@/components/shared/Combobox";
import { Field } from "@/components/shared/Field";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AI_TYPES, MIME_ERROR, aiTypeExpires, withMime, type AiType } from "../files";
import { fullName } from "../model";
import { useUploadDocument } from "../mutations";
import { FilePicker } from "./FilePicker";

type Outcome = { ok: true; data: DocumentUploadResult } | { ok: false; data?: DocumentUploadResult; message: string };

/**
 * Upload with AI (SRS 7.14): POST /applicants/{id}/documents?type=… with the raw file as the body.
 * The API reads the document and checks the name and passport number against this applicant.
 * 200 stores it; 422 means it did not match and nothing was saved.
 */
export function AiUploadDialog({ applicant, open, onOpenChange }: { applicant: ApplicantDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const id = applicant.applicant_id;
  const qc = useQueryClient();
  const upload = useUploadDocument(id);
  const [type, setType] = useState<AiType>("offer_letter");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const busy = upload.isPending;

  const resetForm = () => {
    setFile(null);
    setFileError(null);
    setError(null);
    setOutcome(null);
  };
  const close = () => {
    if (busy) return;
    if (outcome?.ok) {
      void qc.invalidateQueries({ queryKey: keys.applicant(id) });
      void qc.invalidateQueries({ queryKey: keys.applicantDocuments(id) });
    }
    onOpenChange(false);
    resetForm();
    setType("offer_letter");
  };

  const pick = (f: File | null) => {
    setError(null);
    if (f && !withMime(f)) {
      setFile(null);
      setFileError(MIME_ERROR);
      return;
    }
    setFileError(null);
    setFile(f);
  };

  const submit = () => {
    const typed = file && withMime(file);
    if (!typed) return setFileError(MIME_ERROR);
    setError(null);
    upload.mutate(
      { type, file: typed },
      {
        onSuccess: (data) => setOutcome({ ok: true, data }),
        onError: (e) => {
          if (isApiError(e) && e.status === 422) {
            const body = e.body && typeof e.body === "object" ? (e.body as DocumentUploadResult) : undefined;
            setOutcome({ ok: false, data: body, message: body?.ErrorMessage || e.message || "The document does not match this applicant." });
          } else {
            setError(isApiError(e) ? e.message : "Could not upload the document. Try again.");
          }
        },
      },
    );
  };

  const typeLabel = AI_TYPES.find((t) => t.value === type)?.label ?? "Document";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
        className="max-w-lg"
        hideClose={busy}
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        onPointerDownOutside={(e) => busy && e.preventDefault()}
        onInteractOutside={(e) => busy && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" /> Upload with AI
          </DialogTitle>
          <DialogDescription>We read the document and check it matches this applicant.</DialogDescription>
        </DialogHeader>

        {outcome ? (
          <ResultPanel outcome={outcome} applicant={applicant} type={type} typeLabel={typeLabel} />
        ) : (
          <div className="grid gap-4">
            <Field label="Document type" required>
              <Combobox
                value={type}
                onChange={(v) => v && setType(v as AiType)}
                options={AI_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                disabled={busy}
                aria-label="Document type"
              />
            </Field>
            <Field label="File" required error={fileError ?? undefined}>
              <FilePicker file={file} onChange={pick} disabled={busy} />
            </Field>
            {error && <p className="rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">{error}</p>}
          </div>
        )}

        <DialogFooter>
          {!outcome ? (
            <>
              <Button variant="ghost" disabled={busy} onClick={close}>
                Cancel
              </Button>
              <Button variant="primary" disabled={!file || busy} onClick={submit}>
                {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {busy ? "Checking document..." : "Upload and check"}
              </Button>
            </>
          ) : outcome.ok ? (
            <>
              <Button variant="secondary" onClick={resetForm}>
                <Upload /> Upload another
              </Button>
              <Button variant="primary" onClick={close}>
                Done
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={close}>
                Close
              </Button>
              <Button variant="primary" onClick={resetForm}>
                <Upload /> Try another file
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const norm = (s?: string | null) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

function ResultPanel({ outcome, applicant, type, typeLabel }: { outcome: Outcome; applicant: ApplicantDetail; type: AiType; typeLabel: string }) {
  const d = outcome.data;
  const p = applicant.personal;
  const profileName = d?.original_full_name || fullName(p);
  const profilePassport = d?.original_passport_number || p.pp_number;
  // Only flag a mismatch when the API rejected the document and both sides are known.
  const differs = (a?: string | null, b?: string | null) => !outcome.ok && !!a && !!b && norm(a) !== norm(b);

  const rows: { label: string; doc?: string | null; profile?: string | null; bad: boolean }[] = [
    { label: "Full name", doc: d?.extracted_full_name, profile: profileName, bad: differs(d?.extracted_full_name, profileName) || (!outcome.ok && !d?.extracted_full_name) },
    {
      label: "Passport number",
      doc: d?.extracted_passport_number,
      profile: profilePassport,
      bad: differs(d?.extracted_passport_number, profilePassport) || (!outcome.ok && !d?.extracted_passport_number),
    },
    { label: "Issue date", doc: d?.creation_date ? formatDate(d.creation_date) : null, profile: null, bad: false },
    ...(aiTypeExpires(type) ? [{ label: "Expiry date", doc: d?.expiry_date ? formatDate(d.expiry_date) : null, profile: null, bad: false }] : []),
  ];

  return (
    <div
      role="status"
      className={cn(
        "space-y-3 rounded-[var(--radius-card)] border p-4",
        outcome.ok ? "border-status-green-dot/30 bg-status-green-bg" : "border-status-red-dot/30 bg-status-red-bg",
      )}
    >
      <div className={cn("flex items-start gap-2.5", outcome.ok ? "text-status-green-fg" : "text-status-red-fg")}>
        {outcome.ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0" /> : <ShieldAlert className="mt-0.5 size-5 shrink-0" />}
        <div className="min-w-0">
          <p className="font-semibold">{outcome.ok ? "Verified" : "Not verified"}</p>
          <p className="text-sm opacity-90">
            {outcome.ok ? `${typeLabel} saved${d?.file_name ? ` as ${d.file_name}` : ""}.` : `${outcome.message} Nothing was saved.`}
          </p>
        </div>
      </div>
      <div className="overflow-hidden rounded-[var(--radius-control)] border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50 text-left text-xs text-muted-foreground">
              <th className="px-3 py-2 font-medium">Field</th>
              <th className="px-3 py-2 font-medium">On document</th>
              <th className="px-3 py-2 font-medium">On profile</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t">
                <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{r.label}</td>
                <td className={cn("px-3 py-2 font-medium break-words", r.bad && "bg-status-red-bg text-status-red-fg")}>{r.doc || (outcome.ok ? "—" : "Not found")}</td>
                <td className={cn("px-3 py-2 break-words", r.bad && "bg-status-red-bg text-status-red-fg")}>{r.profile || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

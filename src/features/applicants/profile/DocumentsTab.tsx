import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, Eye, FileText, Image as ImageIcon, ShieldAlert, Trash2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { isApiError, uploadToPresigned } from "@/api/client";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useApplicantDocuments } from "@/api/queries";
import type { ApplicantDetail, DocumentType, DocumentUploadResult } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetCloseButton, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/shared/Combobox";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DateField } from "@/components/shared/DateField";
import { Field } from "@/components/shared/Field";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { Pill } from "@/components/shared/Pills";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { formatDate } from "@/lib/format";
import { humanize } from "@/lib/utils";
import { expiryState } from "../model";
import { useDeleteFile, useUploadDocument } from "../mutations";
import { isProfilePhotoFile } from "../photo";

type UploadType = DocumentType | "other";

const TYPE_OPTIONS: { value: UploadType; label: string }[] = [
  { value: "offer_letter", label: "Offer letter" },
  { value: "police_clearance", label: "Police clearance" },
  { value: "medical_certificate", label: "Medical certificate" },
  { value: "other", label: "Other" },
];

const TYPE_LABEL: Record<string, string> = Object.fromEntries(TYPE_OPTIONS.map((t) => [t.value, t.label]));

interface DocRow {
  fileName: string;
  type?: string | null;
  expiry?: string | null;
  uploaded?: string | null;
  size?: string | null;
}

/** GET /applicants/{id}/documents has no documented shape (SRS 7.14), so read known keys defensively. */
function normalise(raw: unknown): DocRow | null {
  if (!raw || typeof raw !== "object") return typeof raw === "string" ? { fileName: raw } : null;
  const o = raw as Record<string, unknown>;
  const str = (...ks: string[]) => ks.map((k) => o[k]).find((v) => typeof v === "string" && v) as string | undefined;
  const fileName = str("file_name", "name", "filename") ?? str("key", "s3_key")?.split("/").pop();
  if (!fileName) return null;
  return {
    fileName,
    type: str("document_name", "type", "document_type"),
    expiry: str("expiry_date", "expiration_date"),
    uploaded: str("created_at", "creation_date", "uploaded_at", "last_modified"),
    size: str("file_size", "size"),
  };
}

const isImage = (n: string) => /\.(png|jpe?g|webp|gif|heic)$/i.test(n);
const isPdf = (n: string) => /\.pdf$/i.test(n);

/** Documents tab (spec 6.5). Loads lazily on first open. */
export function DocumentsTab({ applicant }: { applicant: ApplicantDetail }) {
  const can = useCan();
  const id = applicant.applicant_id;
  const docsQ = useApplicantDocuments(id, true);
  const [preview, setPreview] = useState<DocRow | null>(null);
  const [deleting, setDeleting] = useState<DocRow | null>(null);
  const del = useDeleteFile(id);
  const canUpload = can("applicant.documents.upload") && !applicant.personal.cancelled;

  const rows = useMemo(() => {
    const byName = new Map<string, DocRow>();
    for (const f of applicant.related_files_info ?? []) {
      byName.set(f.file_name, { fileName: f.file_name, type: f.document_name, expiry: f.expiry_date, uploaded: f.created_at, size: f.file_size });
    }
    for (const raw of Array.isArray(docsQ.data) ? docsQ.data : []) {
      const d = normalise(raw);
      if (d && !byName.has(d.fileName)) byName.set(d.fileName, d);
    }
    for (const f of applicant.related_files ?? []) if (!byName.has(f)) byName.set(f, { fileName: f });
    return Array.from(byName.values()).sort((a, b) => (b.uploaded ?? "").localeCompare(a.uploaded ?? ""));
  }, [applicant.related_files_info, applicant.related_files, docsQ.data]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="min-w-0 overflow-hidden">
        <div className="border-b px-5 py-3">
          <h3 className="text-[15px] font-semibold">Files</h3>
        </div>
        {docsQ.isLoading && rows.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : docsQ.error && rows.length === 0 ? (
          <ErrorState error={docsQ.error} onRetry={() => docsQ.refetch()} compact />
        ) : rows.length === 0 ? (
          <EmptyState icon={<FileText />} title="No documents yet" description={canUpload ? "Upload an offer letter, police clearance or medical certificate." : undefined} compact />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="h-10 px-5 font-medium">Document</th>
                  <th className="h-10 px-3 font-medium">Expiry</th>
                  <th className="h-10 px-3 font-medium">Uploaded</th>
                  <th className="h-10 px-3 font-medium">Status</th>
                  <th className="h-10 px-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const state = expiryState(r.expiry, 30);
                  return (
                    <tr key={r.fileName} className="border-t">
                      <td className="max-w-0 px-5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {isImage(r.fileName) ? <ImageIcon className="size-4 shrink-0 text-muted-foreground" /> : <FileText className="size-4 shrink-0 text-muted-foreground" />}
                          <div className="min-w-0">
                            <p className="truncate font-medium">{isProfilePhotoFile(r.fileName) ? "Profile photo" : (TYPE_LABEL[r.type ?? ""] ?? (r.type ? humanize(r.type) : "Document"))}</p>
                            <p className="truncate text-xs text-muted-foreground">{r.fileName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 whitespace-nowrap">{formatDate(r.expiry)}</td>
                      <td className="px-3 whitespace-nowrap text-muted-foreground">{formatDate(r.uploaded)}</td>
                      <td className="px-3">
                        {state === "expired" ? <Pill tone="red">Expired</Pill> : state === "expiring" ? <Pill tone="amber">Expiring</Pill> : state === "valid" ? <Pill tone="green">Valid</Pill> : <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="px-3">
                        <div className="flex justify-end gap-0.5">
                          <Button variant="ghost" size="icon-sm" aria-label={`Preview ${r.fileName}`} onClick={() => setPreview(r)}>
                            <Eye />
                          </Button>
                          <DownloadButton applicantId={id} fileName={r.fileName} />
                          {can("applicant.files.delete") && (
                            <Button variant="ghost" size="icon-sm" aria-label={`Delete ${r.fileName}`} className="hover:text-destructive" onClick={() => setDeleting(r)}>
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canUpload && <UploadPanel applicant={applicant} />}

      <PreviewDrawer applicantId={id} doc={preview} onClose={() => setPreview(null)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this file?"
        description={`${deleting?.fileName ?? ""} will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete file"
        onConfirm={() => deleting && del.mutateAsync(deleting.fileName).then(() => setDeleting(null))}
      />
    </div>
  );
}

function DownloadButton({ applicantId, fileName }: { applicantId: string; fileName: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Download ${fileName}`}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { url } = await ep.files.downloadLink(applicantId, fileName);
          window.open(url, "_blank", "noopener,noreferrer");
        } catch (e) {
          toast.error(isApiError(e) ? e.message : "Could not get a download link.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <Download />
    </Button>
  );
}

/** Preview in a drawer via a short-lived download link (spec 6.5). */
function PreviewDrawer({ applicantId, doc, onClose }: { applicantId: string; doc: DocRow | null; onClose: () => void }) {
  const [state, setState] = useState<{ name: string; url?: string; error?: string } | null>(null);

  const fileName = doc?.fileName;
  useEffect(() => {
    if (!fileName) return;
    let live = true;
    setState({ name: fileName });
    ep.files.downloadLink(applicantId, fileName).then(
      (r) => live && setState({ name: fileName, url: r.url }),
      (e) => live && setState({ name: fileName, error: isApiError(e) ? e.message : "Could not load the preview." }),
    );
    return () => {
      live = false;
    };
  }, [applicantId, fileName]);

  return (
    <Sheet
      open={Boolean(doc)}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setState(null);
        }
      }}
    >
      <SheetContent size="lg">
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
          <div className="min-w-0">
            <SheetTitle className="truncate text-base font-semibold">{TYPE_LABEL[doc?.type ?? ""] ?? (doc?.type ? humanize(doc.type) : "Document")}</SheetTitle>
            <SheetDescription className="truncate text-xs text-muted-foreground">{doc?.fileName}</SheetDescription>
          </div>
          <div className="flex items-center gap-1">
            {state?.url && (
              <Button size="sm" asChild>
                <a href={state.url} target="_blank" rel="noopener noreferrer">
                  <Download /> Download
                </a>
              </Button>
            )}
            <SheetCloseButton />
          </div>
        </div>
        <div className="min-h-0 flex-1 bg-muted p-4">
          {state?.error ? (
            <ErrorState error={new Error(state.error)} title="Could not load the preview" />
          ) : !state?.url ? (
            <Skeleton className="h-full w-full rounded-md bg-card" />
          ) : doc && isImage(doc.fileName) ? (
            <img src={state.url} alt={doc.fileName} className="mx-auto max-h-full rounded-md object-contain shadow-soft" />
          ) : doc && isPdf(doc.fileName) ? (
            <iframe title={doc.fileName} src={state.url} className="h-full w-full rounded-md bg-white" />
          ) : (
            <EmptyState title="No preview for this file type" description="Download it to open." />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Upload with type. The three verified types go through AI verification; "Other" uses a presigned upload. */
function UploadPanel({ applicant }: { applicant: ApplicantDetail }) {
  const id = applicant.applicant_id;
  const qc = useQueryClient();
  const [type, setType] = useState<UploadType>("offer_letter");
  const [otherName, setOtherName] = useState("");
  const [otherExpiry, setOtherExpiry] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ ok: boolean; data?: DocumentUploadResult; message: string } | null>(null);
  const [round, setRound] = useState(0);
  const upload = useUploadDocument(id);

  const other = useMutation({
    mutationFn: async (file: File) => {
      const ext = file.name.split(".").pop() || "bin";
      const fileName = `${otherName.trim().replace(/[^\w-]+/g, "_") || "document"}_${Date.now()}.${ext}`;
      const target = await ep.files.uploadLink(id, fileName, otherName.trim() || "Other", otherExpiry ?? undefined);
      await uploadToPresigned(target, file, setProgress);
    },
    meta: { silentError: true },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.applicant(id) });
      void qc.invalidateQueries({ queryKey: keys.applicantDocuments(id) });
    },
  });

  const onFiles = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setResult(null);
    setProgress(0);
    if (type === "other") {
      other.mutate(file, {
        onSuccess: () => {
          setProgress(null);
          setResult({ ok: true, message: "File uploaded." });
        },
        onError: (e) => {
          setProgress(null);
          setResult({ ok: false, message: isApiError(e) ? e.message : "Upload failed." });
        },
      });
      return;
    }
    upload.mutate(
      { type, file, onProgress: setProgress },
      {
        onSuccess: (data) => (setProgress(null), setResult({ ok: data.verified !== false, data, message: data.message ?? "Document verified and uploaded." })),
        onError: (e) => {
          setProgress(null);
          const body = isApiError(e) ? (e.body as DocumentUploadResult | undefined) : undefined;
          setResult({ ok: false, data: body && typeof body === "object" ? body : undefined, message: isApiError(e) ? e.message : "Upload failed." });
        },
      },
    );
  };

  const busy = upload.isPending || other.isPending;

  return (
    <Card className="h-fit">
      <div className="border-b px-5 py-3">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold">
          <Upload className="size-4 text-muted-foreground" /> Upload
        </h3>
      </div>
      <div className="space-y-4 p-5">
        <Field label="Document type" required>
          <Combobox value={type} onChange={(v) => v && setType(v as UploadType)} options={TYPE_OPTIONS} disabled={busy} />
        </Field>
        {type === "other" && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <Field label="Name" required>
              <Input value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="e.g. Training certificate" />
            </Field>
            <Field label="Expiry date">
              <DateField value={otherExpiry} onChange={setOtherExpiry} />
            </Field>
          </div>
        )}
        <FileDropzone
          key={round}
          onFiles={onFiles}
          progress={progress}
          disabled={busy || (type === "other" && !otherName.trim())}
          title={busy ? (type === "other" ? "Uploading…" : "Uploading and verifying…") : "Drop the file, or browse"}
          hint={type === "other" ? "Image or PDF, up to 10 MB" : "We check the name and passport number match this applicant."}
        />
        {result && <VerificationResult result={result} applicant={applicant} onRetry={() => { setResult(null); setProgress(null); setRound((r) => r + 1); }} />}
      </div>
    </Card>
  );
}

/** AI verification result (spec 6.5, 8): extracted vs expected, side by side. */
function VerificationResult({
  result,
  applicant,
  onRetry,
}: {
  result: { ok: boolean; data?: DocumentUploadResult; message: string };
  applicant: ApplicantDetail;
  onRetry: () => void;
}) {
  const d = result.data;
  const nameMatch = d ? norm(d.extracted_full_name) === norm(d.original_full_name) : undefined;
  const ppMatch = d ? norm(d.extracted_passport_number) === norm(d.original_passport_number) : undefined;

  return (
    <div className={result.ok ? "space-y-3 rounded-[var(--radius-control)] border border-status-green-dot/30 bg-status-green-bg p-3" : "space-y-3 rounded-[var(--radius-control)] border border-status-red-dot/30 bg-status-red-bg p-3"}>
      <p className={result.ok ? "flex items-start gap-2 text-sm font-medium text-status-green-fg" : "flex items-start gap-2 text-sm font-medium text-status-red-fg"}>
        {result.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <ShieldAlert className="mt-0.5 size-4 shrink-0" />}
        {result.ok ? result.message : d?.ErrorMessage || result.message}
      </p>
      {d && (d.extracted_full_name || d.extracted_passport_number) && (
        <table className="w-full rounded-md bg-card text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="px-2 py-1.5 font-medium" />
              <th className="px-2 py-1.5 font-medium">On document</th>
              <th className="px-2 py-1.5 font-medium">Applicant</th>
            </tr>
          </thead>
          <tbody>
            <MatchRow label="Name" found={d.extracted_full_name} expected={d.original_full_name || [applicant.personal.first_name, applicant.personal.last_name].join(" ")} ok={nameMatch} />
            <MatchRow label="Passport" found={d.extracted_passport_number} expected={d.original_passport_number || applicant.personal.pp_number} ok={ppMatch} />
          </tbody>
        </table>
      )}
      {result.ok && d?.expiry_date && <p className="text-xs text-status-green-fg">Valid until {formatDate(d.expiry_date)}</p>}
      {!result.ok && (
        <Button size="sm" onClick={onRetry}>
          <Upload /> Upload again
        </Button>
      )}
    </div>
  );
}

const norm = (s?: string | null) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

function MatchRow({ label, found, expected, ok }: { label: string; found?: string; expected?: string; ok?: boolean }) {
  return (
    <tr className="border-t">
      <td className="px-2 py-1.5 text-muted-foreground">{label}</td>
      <td className="px-2 py-1.5 font-medium">
        <span className="inline-flex items-center gap-1">
          {ok === false ? <XCircle className="size-3.5 text-destructive" /> : ok ? <CheckCircle2 className="size-3.5 text-status-green-fg" /> : null}
          {found || "Not found"}
        </span>
      </td>
      <td className="px-2 py-1.5">{expected || "—"}</td>
    </tr>
  );
}

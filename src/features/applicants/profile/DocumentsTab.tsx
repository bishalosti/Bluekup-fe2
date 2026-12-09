import { useEffect, useMemo, useState } from "react";
import { Download, Eye, FileText, Image as ImageIcon, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { useApplicantDocuments } from "@/api/queries";
import type { ApplicantDetail } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetCloseButton, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { Combobox } from "@/components/shared/Combobox";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DateField } from "@/components/shared/DateField";
import { Field } from "@/components/shared/Field";
import { Pill } from "@/components/shared/Pills";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { formatDate } from "@/lib/format";
import { humanize } from "@/lib/utils";
import { expiryState } from "../model";
import { useDeleteFile } from "../mutations";
import { isProfilePhotoFile } from "../photo";
import {
  UPLOAD_TYPES,
  UPLOAD_TYPE_LABEL,
  fileErrorMessage,
  isAiType,
  isBundle,
  uploadFileName,
  useDownloadAll,
  useFileDownload,
  useFilePermissions,
  useUploadFile,
  type UploadType,
} from "../files";
import { AiUploadDialog } from "./AiUploadDialog";
import { FilePicker } from "./FilePicker";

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

const isImage = (n: string) => /\.(png|jpe?g|webp|gif)$/i.test(n);
const isPdf = (n: string) => /\.pdf$/i.test(n);
const canPreview = (n: string) => isImage(n) || isPdf(n);

const docLabel = (r: DocRow) =>
  isProfilePhotoFile(r.fileName) ? "Profile photo" : (UPLOAD_TYPE_LABEL[r.type ?? ""] ?? (r.type ? humanize(r.type) : "Document"));

export function DocumentsTab({ applicant }: { applicant: ApplicantDetail }) {
  const id = applicant.applicant_id;
  const docsQ = useApplicantDocuments(id, true);
  const { canUpload, canDelete } = useFilePermissions(applicant);
  const [preview, setPreview] = useState<DocRow | null>(null);
  const [deleting, setDeleting] = useState<DocRow | null>(null);
  const [uploading, setUploading] = useState(false);
  const [aiUploading, setAiUploading] = useState(false);
  const del = useDeleteFile(id);
  const dl = useFileDownload(id);

  // Every file, from related_files_info first (it carries dates and types), then the documents list.
  const all = useMemo(() => {
    const byName = new Map<string, DocRow>();
    for (const f of applicant.related_files_info ?? []) {
      byName.set(f.file_name, { fileName: f.file_name, type: f.document_name, expiry: f.expiry_date, uploaded: f.created_at, size: f.file_size });
    }
    for (const raw of Array.isArray(docsQ.data) ? docsQ.data : []) {
      const d = normalise(raw);
      if (d && !byName.has(d.fileName)) byName.set(d.fileName, d);
    }
    for (const f of applicant.related_files ?? []) if (!byName.has(f)) byName.set(f, { fileName: f });
    return Array.from(byName.values());
  }, [applicant.related_files_info, applicant.related_files, docsQ.data]);

  // The backend's download-all.zip is a bundle, not a document: keep it out of the table.
  const bundle = all.find((r) => isBundle(r.fileName));
  const rows = useMemo(
    () => all.filter((r) => !isBundle(r.fileName)).sort((a, b) => (b.uploaded ?? "").localeCompare(a.uploaded ?? "")),
    [all],
  );
  const fileNames = useMemo(() => rows.map((r) => r.fileName), [rows]);
  const zip = useDownloadAll(applicant, fileNames, bundle?.fileName);

  return (
    <>
      <Card className="min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-5 py-3">
          <h3 className="text-[15px] font-semibold">
            Files
            {rows.length > 0 && <span className="tabular ml-2 text-sm font-normal text-muted-foreground">{rows.length}</span>}
          </h3>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={rows.length === 0 || zip.busy} onClick={zip.run}>
              {zip.busy ? <Loader2 className="animate-spin" /> : <Download />}
              Download all
            </Button>
            {canUpload && (
              <>
                <Tooltip content="Reads and verifies offer letters, police clearance and medical certificates">
                  <Button variant="secondary" size="sm" onClick={() => setAiUploading(true)}>
                    <Sparkles /> Upload with AI
                  </Button>
                </Tooltip>
                <Tooltip content="Store any document without checking">
                  <Button variant="primary" size="sm" onClick={() => setUploading(true)}>
                    <Upload /> Upload
                  </Button>
                </Tooltip>
              </>
            )}
          </div>
        </div>
        {bundle?.uploaded && (
          <p className="border-b bg-muted/40 px-5 py-1.5 text-right text-xs text-muted-foreground">Bundle updated {formatDate(bundle.uploaded)}</p>
        )}

        {docsQ.isLoading && rows.length === 0 ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : docsQ.error && rows.length === 0 ? (
          <ErrorState error={docsQ.error} onRetry={() => docsQ.refetch()} compact />
        ) : rows.length === 0 ? (
          <EmptyState icon={<FileText />} title="No documents yet" description={canUpload ? "Upload an offer letter, visa, passport or any other file." : undefined} compact>
            {canUpload && (
              <Button size="sm" onClick={() => setUploading(true)}>
                <Upload /> Upload a file
              </Button>
            )}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="h-10 w-full min-w-48 px-5 font-medium">Document</th>
                  <th className="h-10 px-3 font-medium whitespace-nowrap">Expiry</th>
                  <th className="h-10 px-3 font-medium whitespace-nowrap">Uploaded</th>
                  <th className="h-10 px-3 font-medium whitespace-nowrap">Size</th>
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
                            <div className="flex min-w-0 items-center gap-2">
                              <p className="truncate font-medium">{docLabel(r)}</p>
                              {isAiType(r.type) && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-primary-soft-foreground">
                                  <Sparkles className="size-3" /> Verified by AI
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-muted-foreground">{r.fileName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 whitespace-nowrap">{formatDate(r.expiry)}</td>
                      <td className="px-3 whitespace-nowrap text-muted-foreground">{formatDate(r.uploaded)}</td>
                      <td className="tabular px-3 whitespace-nowrap text-muted-foreground">{r.size || "—"}</td>
                      <td className="px-3">
                        {state === "expired" ? <Pill tone="red">Expired</Pill> : state === "expiring" ? <Pill tone="amber">Expiring</Pill> : state === "valid" ? <Pill tone="green">Valid</Pill> : <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="px-3">
                        <div className="flex justify-end gap-0.5">
                          {canPreview(r.fileName) && (
                            <Button variant="ghost" size="icon-sm" aria-label={`Preview ${r.fileName}`} onClick={() => setPreview(r)}>
                              <Eye />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon-sm" aria-label={`Download ${r.fileName}`} disabled={dl.busy === r.fileName} onClick={() => dl.download(r.fileName)}>
                            {dl.busy === r.fileName ? <Loader2 className="animate-spin" /> : <Download />}
                          </Button>
                          {canDelete && (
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

      <PreviewDrawer applicantId={id} doc={preview} onClose={() => setPreview(null)} onDownload={dl.download} />
      {canUpload && <UploadDialog applicant={applicant} open={uploading} onOpenChange={setUploading} />}
      {canUpload && <AiUploadDialog applicant={applicant} open={aiUploading} onOpenChange={setAiUploading} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this file?"
        description={`${deleting?.fileName ?? ""} will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete file"
        onConfirm={() => deleting && del.mutateAsync(deleting.fileName).then(() => setDeleting(null))}
      />
    </>
  );
}

/** Preview images and PDFs in a drawer, from a fresh presigned link each time it opens. */
function PreviewDrawer({
  applicantId,
  doc,
  onClose,
  onDownload,
}: {
  applicantId: string;
  doc: DocRow | null;
  onClose: () => void;
  onDownload: (fileName: string) => void;
}) {
  const [state, setState] = useState<{ name: string; url?: string; error?: string } | null>(null);

  const fileName = doc?.fileName;
  useEffect(() => {
    if (!fileName) return;
    let live = true;
    setState({ name: fileName });
    ep.files.downloadLink(applicantId, fileName).then(
      (r) => live && setState({ name: fileName, url: r.url }),
      (e) => live && setState({ name: fileName, error: fileErrorMessage(e) }),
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
            <SheetTitle className="truncate text-base font-semibold">{doc ? docLabel(doc) : "Document"}</SheetTitle>
            <SheetDescription className="truncate text-xs text-muted-foreground">{doc?.fileName}</SheetDescription>
          </div>
          <div className="flex items-center gap-1">
            {doc && (
              <Button size="sm" onClick={() => onDownload(doc.fileName)}>
                <Download /> Download
              </Button>
            )}
            <SheetCloseButton />
          </div>
        </div>
        <div className="min-h-0 flex-1 bg-muted p-4">
          {state?.error ? (
            <ErrorState error={new Error(state.error)} title={state.error} />
          ) : !state?.url ? (
            <Skeleton className="h-full w-full rounded-md bg-card" />
          ) : doc && isImage(doc.fileName) ? (
            <img
              src={state.url}
              alt={doc.fileName}
              className="mx-auto max-h-full rounded-md object-contain shadow-soft"
              onError={() => setState((s) => (s ? { ...s, error: "Could not reach file storage. Try again." } : s))}
            />
          ) : (
            <iframe title={doc?.fileName} src={state.url} className="h-full w-full rounded-md bg-white" />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Upload any file through a presigned POST: type, name (Other only), optional expiry, drag and drop. */
function UploadDialog({ applicant, open, onOpenChange }: { applicant: ApplicantDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const upload = useUploadFile(applicant.applicant_id);
  const [type, setType] = useState<UploadType>("visa");
  const [otherName, setOtherName] = useState("");
  const [expiry, setExpiry] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setType("visa");
    setOtherName("");
    setExpiry(null);
    setFile(null);
    setProgress(null);
    setError(null);
  };

  const busy = upload.isPending;
  const target = file ? uploadFileName(type, file, otherName) : null;
  const replaces = target ? (applicant.related_files_info ?? []).some((f) => f.file_name === target) : false;

  const submit = () => {
    if (!file) return;
    setError(null);
    setProgress(0);
    upload.mutate(
      { type, file, otherName, expiry, onProgress: setProgress },
      {
        onSuccess: (name) => {
          toast.success("File uploaded", { description: name });
          onOpenChange(false);
          reset();
        },
        onError: (e) => {
          setProgress(null);
          setError(fileErrorMessage(e));
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Upload a file</DialogTitle>
          <DialogDescription>Stores the file as it is, without reading or checking it.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" required>
              <Combobox
                value={type}
                onChange={(v) => v && setType(v as UploadType)}
                options={UPLOAD_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                disabled={busy}
                aria-label="Type"
              />
            </Field>
            <Field label="Expiry date">
              <DateField value={expiry} onChange={setExpiry} disabled={busy} />
            </Field>
          </div>
          {type === "other" && (
            <Field label="File name" hint="Spaces become underscores.">
              <Input value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder={file?.name ?? "e.g. Training certificate"} disabled={busy} />
            </Field>
          )}
          <Field label="File" required>
            <FilePicker
              file={file}
              onChange={(f) => {
                setError(null);
                setFile(f);
              }}
              progress={progress}
              disabled={busy}
            />
          </Field>
          {target && !busy && (
            <p className="text-xs text-muted-foreground">
              Saved as <span className="font-medium text-foreground">{target}</span>
              {replaces && " and replaces the existing file"}
            </p>
          )}
          {error && <p className="rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={() => (onOpenChange(false), reset())}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!file || busy} onClick={submit}>
            {busy ? <Loader2 className="animate-spin" /> : <Upload />}
            {busy ? "Uploading…" : "Upload"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

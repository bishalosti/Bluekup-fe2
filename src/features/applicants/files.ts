import { useCallback, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, isApiError, uploadToPresigned } from "@/api/client";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import type { ApplicantDetail } from "@/api/types";
import { useSessionUser } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { fullName } from "./model";

/**
 * Applicant files, the way the old app handles them:
 * every file (the backend-built "download-all.zip" included) is listed in related_files_info,
 * and each one moves through a fresh presigned link from GET /file-transfer-links.
 * Presigned links expire, so they are requested on every click and never cached.
 */

export const BUNDLE_FILE = "download-all.zip";
export const isBundle = (name: string) => name.toLowerCase() === BUNDLE_FILE;

/** Plain upload (presigned S3, no checks): the old app's type list, labels as it shows them. */
export const UPLOAD_TYPES = [
  { value: "visa", label: "VISA" },
  { value: "work_permit", label: "WORK PERMIT" },
  { value: "education", label: "EDUCATION" },
  { value: "experience", label: "EXPERIENCE" },
  { value: "license", label: "LICENSE" },
  { value: "police", label: "Police Report" },
  { value: "medical", label: "Medical Report" },
  { value: "cv", label: "CV" },
  { value: "passport", label: "Passport" },
  { value: "other", label: "Other" },
] as const;
export type UploadType = (typeof UPLOAD_TYPES)[number]["value"];

/** Upload with AI (POST /applicants/{id}/documents, SRS 7.14): read and verified against the applicant. */
export const AI_TYPES = [
  { value: "offer_letter", label: "Offer letter" },
  { value: "police_clearance", label: "Police clearance" },
  { value: "medical_certificate", label: "Medical certificate" },
] as const;
export type AiType = (typeof AI_TYPES)[number]["value"];
export const isAiType = (t?: string | null): t is AiType => AI_TYPES.some((x) => x.value === t);
/** Only police clearance and medical certificates expire. */
export const aiTypeExpires = (t: AiType) => t !== "offer_letter";

/** Labels for any stored document type, for the files table. */
export const UPLOAD_TYPE_LABEL: Record<string, string> = {
  ...Object.fromEntries(UPLOAD_TYPES.map((t) => [t.value, t.label])),
  ...Object.fromEntries(AI_TYPES.map((t) => [t.value, t.label])),
};

export const MIME_ERROR = "This document must be uploaded as a JPEG, PNG, or PDF file.";

const MIME_BY_EXT: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", pdf: "application/pdf" };
export const UPLOAD_ACCEPT = "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf";

const extOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");

/** The browser's MIME type, or one read from the extension when the browser gives none. */
export function mimeOf(file: File): string | null {
  const t = file.type || MIME_BY_EXT[extOf(file.name)] || "";
  return Object.values(MIME_BY_EXT).includes(t) ? t : null;
}

/** The file with a MIME type the API accepts (read from the extension when the browser gave none), or null. */
export function withMime(file: File): File | null {
  const mime = mimeOf(file);
  if (!mime) return null;
  return file.type === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified });
}

/** "<file_type>.<ext>" (e.g. "visa.png"); for "other", the user's name with spaces replaced by "_". */
export function uploadFileName(type: UploadType, file: File, otherName?: string): string {
  const mime = mimeOf(file);
  const ext = extOf(file.name) || (mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : "jpg");
  if (type !== "other") return `${type}.${ext}`;
  const base = (otherName?.trim() || file.name).replace(/\s+/g, "_");
  return extOf(base) ? base : `${base}.${ext}`;
}

/** The two messages the spec asks for: storage unreachable vs. file gone. */
export function fileErrorMessage(e: unknown): string {
  if (isApiError(e) && (e.status === 403 || e.status === 404)) return "This file is no longer available.";
  if (e instanceof StorageError || (isApiError(e) && (e.status === 0 || e.kind === "network"))) return "Could not reach file storage. Try again.";
  return isApiError(e) && e.message ? e.message : "Could not reach file storage. Try again.";
}

class StorageError extends Error {}

/** Who may upload or delete on this applicant: admin, super agency, and agency for its own applicants only. */
export function useFilePermissions(applicant: ApplicantDetail) {
  const can = useCan();
  const user = useSessionUser();
  const ownAgency = user?.role !== "agency" || (!!user.agencyId && user.agencyId === applicant.personal.agency_id);
  const live = !applicant.personal.cancelled;
  return {
    canUpload: can("applicant.documents.upload") && ownAgency && live,
    canDelete: can("applicant.files.delete") && ownAgency,
  };
}

/** Save a presigned URL through an <a download>, so the browser keeps the page and names the file. */
function saveUrl(url: string, fileName: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Download one file: a fresh link on every click. */
export function useFileDownload(applicantId: string) {
  const [busy, setBusy] = useState<string | null>(null);
  const download = useCallback(
    async (fileName: string) => {
      setBusy(fileName);
      try {
        const { url } = await ep.files.downloadLink(applicantId, fileName);
        saveUrl(url, fileName);
      } catch (e) {
        toast.error(fileErrorMessage(e));
      } finally {
        setBusy(null);
      }
    },
    [applicantId],
  );
  return { download, busy };
}

/**
 * "Download all": the backend's download-all.zip when it exists; otherwise build one in the browser
 * from every file's presigned link (4 at a time), with a progress toast that can be cancelled.
 */
export function useDownloadAll(applicant: ApplicantDetail, fileNames: string[], bundle: string | undefined) {
  const id = applicant.applicant_id;
  const [busy, setBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  const run = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    let progressToast: string | number | undefined;
    try {
      if (bundle) {
        const { url } = await ep.files.downloadLink(id, bundle);
        saveUrl(url, bundle);
        return;
      }
      await zipInBrowser();
    } catch (e) {
      if (progressToast !== undefined) toast.dismiss(progressToast);
      toast.error(fileErrorMessage(e));
    } finally {
      ctrl.current = null;
      setBusy(false);
    }

    async function zipInBrowser() {
      const abort = new AbortController();
      ctrl.current = abort;
      const total = fileNames.length;
      const toastId = toast.loading(`Preparing 0 of ${total} files`, { duration: Infinity });
      progressToast = toastId;
      const progress = (n: number) =>
        toast.loading(`Preparing ${n} of ${total} files`, {
          id: toastId,
          duration: Infinity,
          action: { label: "Cancel", onClick: () => abort.abort() },
        });
      progress(0);

      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const failed: string[] = [];
      let done = 0;
      const queue = [...fileNames];

      const worker = async () => {
        while (queue.length && !abort.signal.aborted) {
          const name = queue.shift()!;
          try {
            const { url } = await ep.files.downloadLink(id, name);
            const res = await fetch(url, { signal: abort.signal }).catch((e) => {
              throw abort.signal.aborted ? e : new StorageError();
            });
            if (!res.ok) throw new StorageError();
            zip.file(name, await res.blob(), { binary: true });
          } catch (e) {
            if (abort.signal.aborted) return;
            failed.push(name);
            if (!(e instanceof StorageError) && !isApiError(e)) throw e;
          } finally {
            if (!abort.signal.aborted) progress(++done);
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(4, total) }, worker));
      if (abort.signal.aborted) {
        toast.dismiss(toastId);
        toast("Download cancelled");
        return;
      }
      // A fresh toast, so the progress toast's Cancel action doesn't carry over.
      toast.dismiss(toastId);
      if (failed.length === total) {
        toast.error("Could not reach file storage. Try again.");
        return;
      }
      const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
      const safe = (s: string) => s.trim().replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "");
      const name = [safe(fullName(applicant.personal)), safe(applicant.personal.pp_number ?? "")].filter(Boolean).join("_") || id;
      const href = URL.createObjectURL(blob);
      saveUrl(href, `${name}_documents.zip`);
      setTimeout(() => URL.revokeObjectURL(href), 30_000);
      if (failed.length) {
        toast.warning(`Downloaded ${total - failed.length} of ${total} files`, { duration: 8000, description: `Could not reach: ${failed.join(", ")}` });
      } else {
        toast.success(`Downloaded ${total} files`);
      }
    }
  }, [applicant.personal, bundle, busy, fileNames, id]);

  return { run, busy };
}

/** Upload through a presigned POST (fields first, then "file"), then refetch the applicant. */
export function useUploadFile(applicantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { type: UploadType; file: File; otherName?: string; expiry?: string | null; onProgress: (pct: number) => void }) => {
      if (!mimeOf(v.file)) throw new ApiError(400, "validation", MIME_ERROR);
      const fileName = uploadFileName(v.type, v.file, v.otherName);
      const target = await ep.files.uploadLink(applicantId, fileName, v.type, v.expiry ?? undefined);
      try {
        await uploadToPresigned(target, v.file, v.onProgress);
      } catch {
        throw new StorageError();
      }
      return fileName;
    },
    meta: { silentError: true },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.applicant(applicantId) });
      void qc.invalidateQueries({ queryKey: keys.applicantDocuments(applicantId) });
    },
  });
}

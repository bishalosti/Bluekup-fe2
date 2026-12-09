import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import type { ApplicantDetail } from "@/api/types";
import { env } from "@/lib/env";

/**
 * Applicant profile picture.
 * The API has no photo endpoint: the photo is the applicant's file named `profile.JPG`, stored next to the
 * other documents and read or written through presigned S3 links (GET /file-transfer-links, SRS 14.2).
 */
export const PROFILE_PHOTO_FILE = "profile.JPG";
const PROFILE_PHOTO_DOC = "profile";

const IMAGE = /\.(jpe?g|png|webp|gif|heic)$/i;
const PROFILE_NAME = /^profile\.(jpe?g|png|webp)$/i;
const PHOTO_WORD = /(photo|picture|portrait|headshot|pp[_-]?size)/i;

/** The applicant's photo file: `profile.JPG` (any case) first, then an image whose name says it is a photo. */
export function photoFileOf(detail?: Pick<ApplicantDetail, "related_files" | "related_files_info"> | null) {
  if (!detail) return undefined;
  const names = [...(detail.related_files_info ?? []).map((f) => f.file_name), ...(detail.related_files ?? [])];
  const exact = names.find((n) => n === PROFILE_PHOTO_FILE) ?? names.find((n) => PROFILE_NAME.test(n));
  if (exact) return exact;
  const info = detail.related_files_info ?? [];
  return info.find((f) => IMAGE.test(f.file_name) && (PHOTO_WORD.test(f.document_name ?? "") || PHOTO_WORD.test(f.file_name)))?.file_name;
}

/** Is this file the profile photo (labelled "Profile photo" in Documents). */
export const isProfilePhotoFile = (fileName: string) => PROFILE_NAME.test(fileName);

/** Presigned download URL for the photo. Cached a few minutes because the links expire. */
export function usePhotoUrl(detail?: ApplicantDetail | null) {
  const file = photoFileOf(detail);
  const q = useQuery({
    queryKey: keys.applicantPhoto(detail?.applicant_id ?? "", file ?? ""),
    queryFn: () => ep.files.downloadLink(detail!.applicant_id, file!).then((r) => r.url),
    enabled: Boolean(detail && file),
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: false,
  });
  return q.data;
}

export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

/** Upload a new profile photo: resize to JPEG, get an upload link for profile.JPG, send it to S3. */
export function useUploadPhoto(applicantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      if (!file.type.startsWith("image/") && !IMAGE.test(file.name)) throw new Error("Choose an image file (JPG, PNG or WebP).");
      if (file.size > MAX_INPUT_BYTES) throw new Error("That image is larger than 15 MB. Choose a smaller one.");
      const jpeg = await toJpeg(file);
      const link = await ep.files.uploadLink(applicantId, PROFILE_PHOTO_FILE, PROFILE_PHOTO_DOC);
      if (env.previewMode) {
        const { mockStorePhoto } = await import("@/dev/mockApi");
        mockStorePhoto(applicantId, PROFILE_PHOTO_FILE, await blobToDataUrl(jpeg), jpeg.size);
        return;
      }
      await sendToS3(link.url, link.fields, jpeg);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.applicant(applicantId) });
      void qc.invalidateQueries({ queryKey: keys.applicantDocuments(applicantId) });
      // Same file name, so drop the cached link: a fresh link makes the browser load the new picture.
      void qc.removeQueries({ queryKey: ["applicantPhoto", applicantId] });
    },
  });
}

/** Presigned POST (url + form fields) or, when there are no fields, presigned PUT. No auth header: S3 rejects it. */
async function sendToS3(url: string, fields: Record<string, string> | undefined, blob: Blob) {
  let res: Response;
  try {
    if (fields && Object.keys(fields).length > 0) {
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      if (!("Content-Type" in fields) && !("content-type" in fields)) form.append("Content-Type", "image/jpeg");
      form.append("file", blob, PROFILE_PHOTO_FILE); // S3 requires the file to be the last field
      res = await fetch(url, { method: "POST", body: form });
    } else {
      res = await fetch(url, { method: "PUT", body: blob, headers: { "Content-Type": "image/jpeg" } });
    }
  } catch {
    throw new Error("Could not reach file storage. Check your connection and try again.");
  }
  if (!res.ok) throw new Error(`File storage refused the upload (${res.status}). Try again.`);
}

/** Square-ish JPEG, longest side at most 1024 px, so photos stay small and load fast. */
async function toJpeg(file: File, maxSide = 1024, quality = 0.88): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // HEIC and other formats the browser cannot decode: upload as is.
    if (/jpe?g/i.test(file.type)) return file;
    throw new Error("This browser cannot read that image. Use a JPG or PNG.");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process that image."))), "image/jpeg", quality),
  );
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

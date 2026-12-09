import { useRef, useState, type DragEvent } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { ApplicantDetail } from "@/api/types";
import { Avatar } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { PHOTO_ACCEPT, photoFileOf, usePhotoUrl, useUploadPhoto } from "../photo";

/**
 * Applicant photo in the profile header (`profile.JPG` in the applicant's files).
 * Staff who can upload documents click it (or drop an image on it) to upload a new one.
 * Others click it to see it larger, when there is a photo.
 */
export function ProfilePhoto({
  applicant,
  name,
  canUpload,
  className,
}: {
  applicant: ApplicantDetail;
  name: string;
  canUpload: boolean;
  className?: string;
}) {
  const src = usePhotoUrl(applicant);
  const hasPhoto = Boolean(photoFileOf(applicant));
  const upload = useUploadPhoto(applicant.applicant_id);
  const input = useRef<HTMLInputElement>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [viewing, setViewing] = useState(false);

  const shown = localPreview ?? src;
  const busy = upload.isPending;

  const send = (file: File | undefined) => {
    if (!file || busy) return;
    const preview = URL.createObjectURL(file);
    setLocalPreview(preview);
    upload.mutate(file, {
      onSuccess: () => toast.success("Profile photo updated"),
      onError: (e) => {
        setLocalPreview(null);
        toast.error(e instanceof Error ? e.message : "Could not upload the photo.");
      },
      onSettled: () => {
        // Keep the local preview until the fresh link has loaded, then let it go.
        setTimeout(() => {
          setLocalPreview(null);
          URL.revokeObjectURL(preview);
        }, 4000);
      },
    });
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (canUpload) send(e.dataTransfer.files?.[0]);
  };

  const label = canUpload ? (hasPhoto ? "Change profile photo" : "Upload profile photo") : "View profile photo";

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={!canUpload && !shown}
        onClick={() => (canUpload ? input.current?.click() : setViewing(true))}
        onDragOver={(e) => {
          if (!canUpload) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={cn(
          "group relative size-16 shrink-0 rounded-full outline-none transition-shadow duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default",
          canUpload && "cursor-pointer",
          dragOver && "ring-2 ring-primary ring-offset-2 ring-offset-background",
          className,
        )}
      >
        <Avatar name={name} src={shown} className="size-full text-lg ring-1 ring-border" />
        {canUpload && (
          <span
            aria-hidden
            className={cn(
              "absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100",
              (busy || dragOver) && "opacity-100",
            )}
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
          </span>
        )}
        {canUpload && !busy && (
          <span
            aria-hidden
            className="absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-xs transition-transform duration-150 group-hover:scale-110"
          >
            <Camera className="size-3" />
          </span>
        )}
      </button>
      {canUpload && (
        <input
          ref={input}
          type="file"
          accept={PHOTO_ACCEPT}
          className="hidden"
          onChange={(e) => {
            send(e.target.files?.[0]);
            e.target.value = ""; // allow choosing the same file again
          }}
        />
      )}
      <Dialog open={viewing} onOpenChange={setViewing}>
        <DialogContent className="max-w-sm p-3">
          <DialogTitle className="sr-only">{name}</DialogTitle>
          {shown && <img src={shown} alt={name} className="w-full rounded-[var(--radius-control)] object-cover" />}
        </DialogContent>
      </Dialog>
    </>
  );
}

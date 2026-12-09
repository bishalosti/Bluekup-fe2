import { FileText, Image as ImageIcon, X } from "lucide-react";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { MIME_ERROR, UPLOAD_ACCEPT } from "../files";

const MB = 1024 * 1024;
export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < MB) return `${Math.round(n / 1024)} KB`;
  return `${(n / MB).toFixed(1)} MB`;
}

/**
 * One file for an upload dialog: a dropzone until a file is chosen, then the file's name and size
 * with a remove button and, while sending, a progress bar.
 */
export function FilePicker({
  file,
  onChange,
  progress,
  disabled,
}: {
  file: File | null;
  onChange: (file: File | null) => void;
  progress?: number | null;
  disabled?: boolean;
}) {
  if (!file) {
    return (
      <FileDropzone
        accept={UPLOAD_ACCEPT}
        rejectMessage={MIME_ERROR}
        onFiles={(f) => onChange(f[0] ?? null)}
        disabled={disabled}
        title="Drop the file, or browse"
        hint="JPEG, PNG or PDF, up to 10 MB"
      />
    );
  }
  const image = /^image\//.test(file.type) || /\.(png|jpe?g)$/i.test(file.name);
  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-control)] border bg-card px-3 py-2.5">
      <div className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground [&_svg]:size-4">
        {image ? <ImageIcon /> : <FileText />}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate text-sm font-medium" title={file.name}>
            {file.name}
          </p>
          <span className="tabular shrink-0 text-xs text-muted-foreground">
            {progress != null ? `${Math.round(progress)}%` : formatBytes(file.size)}
          </span>
        </div>
        {progress != null && (
          <div className="h-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
      {!disabled && (
        <button
          type="button"
          aria-label={`Remove ${file.name}`}
          className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={() => onChange(null)}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

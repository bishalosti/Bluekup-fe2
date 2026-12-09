import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Camera, FileText, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const DEFAULT_ACCEPT = "image/*,application/pdf";
const MB = 1024 * 1024;

/**
 * Drag-and-drop upload for images and PDFs, with camera capture on phones and a progress bar (spec 7).
 * The parent does the upload and passes `progress` (0 to 100) while it runs.
 */
export function FileDropzone({
  onFiles,
  accept = DEFAULT_ACCEPT,
  multiple = false,
  maxSizeMb = 10,
  camera = true,
  progress,
  disabled,
  title = "Drop a file here, or browse",
  hint = "Image or PDF, up to 10 MB",
  icon,
  rejectMessage,
  className,
}: {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  maxSizeMb?: number;
  camera?: boolean;
  progress?: number | null;
  disabled?: boolean;
  title?: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  /** Shown instead of the default when a file of the wrong type is chosen. */
  rejectMessage?: string;
  className?: string;
}) {
  const inputId = useId();
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<File[]>([]);
  const uploading = progress != null && progress < 100;

  const accepts = (file: File) =>
    accept.split(",").some((rule) => {
      const r = rule.trim();
      if (r.endsWith("/*")) return file.type.startsWith(r.slice(0, -1));
      return file.type === r || file.name.toLowerCase().endsWith(r.replace(/^\./, "."));
    });

  const handle = (list: FileList | null) => {
    if (!list?.length) return;
    const files = Array.from(list).slice(0, multiple ? undefined : 1);
    const wrongType = files.find((f) => !accepts(f));
    if (wrongType) return setError(rejectMessage ?? `${wrongType.name} is not a supported file type.`);
    const tooBig = files.find((f) => f.size > maxSizeMb * MB);
    if (tooBig) return setError(`${tooBig.name} is larger than ${maxSizeMb} MB.`);
    setError(null);
    setPicked(files);
    onFiles(files);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!disabled && !uploading) handle(e.dataTransfer.files);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-dashed border-input bg-card px-6 py-8 text-center transition-colors duration-150",
          "hover:border-primary/60 hover:bg-primary-soft/40 focus-within:border-primary",
          dragging && "border-primary bg-primary-soft/60",
          (disabled || uploading) && "pointer-events-none opacity-60",
          error && "border-destructive",
        )}
      >
        <div className="grid size-11 place-items-center rounded-full bg-primary-soft text-primary-soft-foreground [&_svg]:size-5">
          {icon ?? <UploadCloud />}
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <input
          ref={fileRef}
          id={inputId}
          type="file"
          className="sr-only"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(e) => {
            handle(e.target.files);
            e.target.value = "";
          }}
        />
      </label>

      {camera && (
        <div className="flex justify-center sm:hidden">
          <Button type="button" size="sm" onClick={() => cameraRef.current?.click()} disabled={disabled || uploading}>
            <Camera /> Take photo
          </Button>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              handle(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      {picked.length > 0 && progress != null && (
        <ul className="space-y-2">
          {picked.map((f) => (
            <li key={f.name} className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium">{f.name}</span>
                  <span className="tabular text-muted-foreground">{Math.round(progress)}%</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out" style={{ width: `${progress}%` }} />
                </div>
              </div>
              {!uploading && (
                <button type="button" aria-label="Remove" className="text-muted-foreground hover:text-foreground" onClick={() => setPicked([])}>
                  <X className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

import { useState } from "react";
import { CheckCircle2, IdCard, Loader2, RotateCcw } from "lucide-react";
import { isApiError } from "@/api/client";
import * as ep from "@/api/endpoints";
import type { ScanResult } from "@/api/types";
import { Button } from "@/components/ui/button";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { cn } from "@/lib/utils";
import { passportFromMessage } from "./mapScan";

type Mode = "single" | "two";
type Side = "single" | "front" | "back";

/**
 * Passport capture (spec 6.4, 7): single page, or two pages (identity page, then address page).
 * Calls POST /scan with sides=single, or front then back with the passport number.
 */
export function PassportScanner({
  onResult,
  onDuplicate,
  onError,
}: {
  onResult: (scan: ScanResult, side: Side) => void;
  onDuplicate: (passport: string | undefined, message: string) => void;
  onError: (message: string | null) => void;
}) {
  const [mode, setMode] = useState<Mode>("single");
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState<Side | null>(null);
  const [front, setFront] = useState<ScanResult | null>(null);
  const [done, setDone] = useState<Side[]>([]);

  const side: Side = mode === "single" ? "single" : front ? "back" : "front";

  const scan = async (file: File) => {
    onError(null);
    setBusy(side);
    setProgress(0);
    try {
      const result = await ep.applicants.scan(file, side === "back" ? { sides: "back", pp_number: front?.pp_number } : { sides: side }, setProgress);
      if (side === "front") setFront(result);
      setDone((d) => [...d, side]);
      onResult(result, side);
    } catch (e) {
      const message = isApiError(e) ? e.message : "The scan failed. Try a clearer photo, or enter the details manually.";
      if (isApiError(e) && e.kind === "unprocessable") onDuplicate(passportFromMessage(message), message);
      else onError(message);
      setProgress(null);
    } finally {
      setBusy(null);
    }
  };

  const reset = () => {
    setFront(null);
    setDone([]);
    setProgress(null);
    onError(null);
  };

  const finished = mode === "single" ? done.includes("single") : done.includes("back");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Passport pages" className="inline-flex rounded-[var(--radius-control)] border bg-muted p-0.5">
          {(
            [
              ["single", "Single page"],
              ["two", "Two pages"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              disabled={Boolean(busy)}
              onClick={() => {
                setMode(value);
                reset();
              }}
              className={cn(
                "h-8 rounded-[6px] px-3 text-sm font-medium transition-colors duration-150",
                mode === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {done.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={Boolean(busy)}>
            <RotateCcw /> Scan again
          </Button>
        )}
      </div>

      {mode === "two" && (
        <ol className="flex flex-wrap gap-2 text-xs">
          {(["front", "back"] as const).map((s, i) => (
            <li
              key={s}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1",
                done.includes(s) ? "border-transparent bg-status-green-bg text-status-green-fg" : side === s ? "border-primary/40 bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground",
              )}
            >
              {done.includes(s) ? <CheckCircle2 className="size-3.5" /> : <span className="tabular">{i + 1}</span>}
              {s === "front" ? "Identity page" : "Address page"}
            </li>
          ))}
        </ol>
      )}

      {finished ? (
        <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-status-green-dot/30 bg-status-green-bg px-4 py-3 text-sm text-status-green-fg">
          <CheckCircle2 className="size-5 shrink-0" />
          <span>Scan read. The fields it filled are highlighted below. Please check them.</span>
        </div>
      ) : (
        <FileDropzone
          key={side}
          onFiles={(f) => f[0] && scan(f[0])}
          progress={progress}
          disabled={Boolean(busy)}
          icon={busy ? <Loader2 className="animate-spin" /> : <IdCard />}
          title={
            busy
              ? "Reading passport…"
              : side === "back"
                ? "Now scan the address page"
                : side === "front"
                  ? "Scan the identity page (photo page)"
                  : "Scan passport"
          }
          hint="Photo or PDF. Lay it flat in good light, all four corners visible."
        />
      )}
    </div>
  );
}

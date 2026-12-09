import type { ReactNode } from "react";
import type { DemandStatus, EventType, PaymentStatus, SelectionStatus, TRCStatus } from "@/api/types";
import {
  DEMAND_STATUS_META,
  EVENT_TYPE_META,
  PAYMENT_META,
  SELECTION_META,
  STAGE_BY_ID,
  STATUS_LABELS,
  TRC_META,
  stageOf,
  type StageId,
  type Tone,
} from "@/lib/status";
import { ChevronDown } from "lucide-react";
import { cn, humanize } from "@/lib/utils";

const toneClass: Record<Tone, string> = {
  grey: "bg-status-grey-bg text-status-grey-fg",
  blue: "bg-status-blue-bg text-status-blue-fg",
  violet: "bg-status-violet-bg text-status-violet-fg",
  amber: "bg-status-amber-bg text-status-amber-fg",
  green: "bg-status-green-bg text-status-green-fg",
  red: "bg-status-red-bg text-status-red-fg",
};

const dotClass: Record<Tone, string> = {
  grey: "bg-status-grey-dot",
  blue: "bg-status-blue-dot",
  violet: "bg-status-violet-dot",
  amber: "bg-status-amber-dot",
  green: "bg-status-green-dot",
  red: "bg-status-red-dot",
};

/** Base pill. Always carries text, so colour is never the only signal (spec 11). */
export function Pill({
  tone,
  children,
  dot = true,
  strike,
  className,
  title,
}: {
  tone: Tone;
  children: ReactNode;
  dot?: boolean;
  strike?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-[22px] max-w-full items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        toneClass[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dotClass[tone])} />}
      <span className={cn("truncate", strike && "line-through decoration-1")}>{children}</span>
    </span>
  );
}

export function ToneDot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 rounded-full", dotClass[tone], className)} />;
}

/** Pipeline status: label of the exact API status, coloured by its stage. */
/** With onClick (only pass it when the user may change the status) the pill becomes a button. */
export function StatusPill({ status, className, onClick }: { status?: string | null; className?: string; onClick?: () => void }) {
  if (!status || status === "N/A") {
    if (!onClick) return <span className="text-muted-foreground">—</span>;
  }
  const stage = stageOf(status);
  const label = status && status !== "N/A" ? (STATUS_LABELS[status as keyof typeof STATUS_LABELS] ?? humanize(status)) : null;
  const pill = label ? (
    <Pill tone={stage?.tone ?? "grey"} className={className} title={onClick ? undefined : stage ? `${stage.label} stage` : undefined}>
      {label}
    </Pill>
  ) : (
    <span className="text-sm text-muted-foreground">Set</span>
  );
  if (!onClick) return pill;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Status: ${label ?? "not set"}. Change status`}
      title={stage ? `${stage.label} stage. Click to change` : "Click to change status"}
      className="inline-flex max-w-full cursor-pointer items-center gap-0.5 rounded-full transition-shadow hover:ring-2 hover:ring-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {pill}
      <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** Stage pill: shows the stage, either from a stage id or from an API status. */
export function StagePill({ stage, status, className }: { stage?: StageId; status?: string | null; className?: string }) {
  const s = stage ? STAGE_BY_ID[stage] : stageOf(status);
  if (!s) return <span className="text-muted-foreground">—</span>;
  return (
    <Pill tone={s.tone} className={className}>
      {s.label}
    </Pill>
  );
}

export function SelectionPill({ selection, className }: { selection?: string | null; className?: string }) {
  const meta = selection ? SELECTION_META[selection as SelectionStatus] : undefined;
  if (!meta) return <span className="text-muted-foreground">—</span>;
  return (
    <Pill tone={meta.tone} strike={meta.strike} className={className}>
      {meta.label}
    </Pill>
  );
}

export function PaymentPill({ status, className }: { status?: string | null; className?: string }) {
  const meta = status ? PAYMENT_META[status as PaymentStatus] : undefined;
  if (!meta) return <span className="text-muted-foreground">—</span>;
  return (
    <Pill tone={meta.tone} className={className}>
      {meta.label}
    </Pill>
  );
}

export function TrcPill({ status, className }: { status?: string | null; className?: string }) {
  const meta = status ? TRC_META[status as TRCStatus] : undefined;
  if (!meta) return <span className="text-muted-foreground">—</span>;
  return (
    <Pill tone={meta.tone} className={className}>
      {meta.label}
    </Pill>
  );
}

export function DemandStatusPill({ status, className }: { status?: string | null; className?: string }) {
  const meta = status ? DEMAND_STATUS_META[status as DemandStatus] : undefined;
  if (!meta) return <span className="text-muted-foreground">—</span>;
  return (
    <Pill tone={meta.tone} className={className}>
      {meta.label}
    </Pill>
  );
}

export function EventTypePill({ type, className }: { type?: string | null; className?: string }) {
  const meta = type ? EVENT_TYPE_META[type as EventType] : undefined;
  if (!meta) return <span className="text-muted-foreground">—</span>;
  return (
    <Pill tone={meta.tone} className={className}>
      {meta.label}
    </Pill>
  );
}

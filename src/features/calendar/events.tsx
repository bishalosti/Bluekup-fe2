import { useMemo } from "react";
import { CalendarDays, FileCheck2, Plane, ShieldCheck, UserRoundSearch, type LucideIcon } from "lucide-react";
import { useCompanies, useEveryDemand } from "@/api/queries";
import type { CalendarEvent, EventType } from "@/api/types";
import { EventTypePill } from "@/components/shared/Pills";
import { usePositionLabel } from "@/features/applicants/model";
import { display } from "@/lib/format";
import { EVENT_TYPE_META } from "@/lib/status";
import { cn } from "@/lib/utils";

/** Calendar events (SRS 11): read-only projections of demand-application dates. */

export const EVENT_ICONS: Record<EventType, LucideIcon> = {
  FLIGHT: Plane,
  INTERVIEW: UserRoundSearch,
  APPOINTMENT: CalendarDays,
  PCC_RECEIVED: ShieldCheck,
  PCC_APOSTILLE: FileCheck2,
};

const TONE_BG: Record<string, string> = {
  green: "bg-status-green-bg text-status-green-fg",
  blue: "bg-status-blue-bg text-status-blue-fg",
  violet: "bg-status-violet-bg text-status-violet-fg",
  amber: "bg-status-amber-bg text-status-amber-fg",
  red: "bg-status-red-bg text-status-red-fg",
  grey: "bg-status-grey-bg text-status-grey-fg",
};

export const eventToneClass = (type: EventType) => TONE_BG[EVENT_TYPE_META[type]?.tone ?? "grey"];
export const eventKey = (e: CalendarEvent, i = 0) => `${e.applicant_id}:${e.demand_id}:${e.event_type}:${e.event_date}:${i}`;

/** Events carry demand_id and company_id only: titles come from the cached lists (no raw IDs, spec 10 #12). */
export function useEventLabels() {
  const demands = useEveryDemand();
  const companies = useCompanies();
  const positionLabel = usePositionLabel();
  return useMemo(() => {
    const titles = new Map((demands.data ?? []).map((d) => [d.demand_id, d.title || "Untitled demand"]));
    const names = new Map((companies.data ?? []).map((c) => [c.company_id, c.name || "Company"]));
    return {
      demand: (id?: string | null) => (id ? (titles.get(id) ?? "Demand") : "—"),
      company: (e: CalendarEvent) => (e.company_name && e.company_name !== "N/A" ? e.company_name : e.company_id ? (names.get(e.company_id) ?? "—") : "—"),
      position: (v?: string | null) => positionLabel(v),
    };
  }, [demands.data, companies.data, positionLabel]);
}

export function EventIcon({ type, className }: { type: EventType; className?: string }) {
  const Icon = EVENT_ICONS[type] ?? CalendarDays;
  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", eventToneClass(type), className)} aria-hidden>
      <Icon className="size-4" />
    </span>
  );
}

/** One event: type icon and colour, applicant, demand, company and position label (spec 6.10). */
export function EventRow({
  event: e,
  labels,
  onOpen,
  showPill = true,
  className,
}: {
  event: CalendarEvent;
  labels: ReturnType<typeof useEventLabels>;
  onOpen: (e: CalendarEvent) => void;
  showPill?: boolean;
  className?: string;
}) {
  const sub = [labels.demand(e.demand_id), labels.company(e), labels.position(e.position)].filter((x) => x && x !== "—").join(" · ");
  return (
    <button
      type="button"
      onClick={() => onOpen(e)}
      className={cn(
        "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
        className,
      )}
    >
      <EventIcon type={e.event_type} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{display(e.name)}</span>
        <span className="block truncate text-xs text-muted-foreground">{sub || "—"}</span>
      </span>
      {showPill && <EventTypePill type={e.event_type} className="hidden sm:inline-flex" />}
    </button>
  );
}

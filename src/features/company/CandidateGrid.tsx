import { useMemo, useState, type ReactNode } from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterBar, type FilterDef } from "@/components/shared/FilterBar";
import { EmptyState, NoResults } from "@/components/shared/States";
import { useDemandPositionLabel } from "@/features/demands/model";
import { useUrlState } from "@/hooks/useUrlState";
import { cn } from "@/lib/utils";
import { CandidateCard, CandidateCardSkeleton } from "./CandidateCard";
import { CandidateDrawer } from "./CandidateProfile";
import { decisionOf, type Decision } from "./candidate";
import type { CandidateEntry } from "./portfolio";

/** Views of the grid. "deployed" is a pipeline fact, the rest are the company's own decisions. */
export const SHOW = [
  { id: "all", label: "All" },
  { id: "review", label: "To review" },
  { id: "selected", label: "Selected" },
  { id: "rejected", label: "Rejected" },
  { id: "revoked", label: "Revoked" },
  { id: "deployed", label: "Deployed" },
] as const;
export type ShowId = (typeof SHOW)[number]["id"];

const SHOW_TO_DECISION: Partial<Record<ShowId, Decision>> = { review: "review", selected: "SELECTED", rejected: "REJECTED", revoked: "REVOKED" };

function matchesShow(e: CandidateEntry, show: ShowId) {
  const live = !e.applicant.cancelled;
  if (show === "all") return true;
  if (show === "deployed") return live && e.applicant.status === "DEPLOYED";
  return live && decisionOf(e.applicant.selection, e.demand.status) === SHOW_TO_DECISION[show];
}

const ORDER: Record<Decision, number> = { review: 0, SELECTED: 1, REJECTED: 2, REVOKED: 3, none: 4 };
const rank = (e: CandidateEntry) => (e.applicant.cancelled ? 9 : ORDER[decisionOf(e.applicant.selection, e.demand.status)]);

const PAGE = 24;

/**
 * Candidate grid with search, decision chips (counts included) and position or demand filter.
 * Filters and the open candidate live in the URL (spec 4.3). Shows 24 cards, then "Show more" (F1).
 */
export function CandidateGrid({
  entries,
  isLoading,
  mode,
  demandOptions,
  empty,
}: {
  entries: CandidateEntry[];
  isLoading?: boolean;
  /** "demand": one demand, filter by position. "all": every demand, filter by demand. */
  mode: "demand" | "all";
  demandOptions?: { value: string; label: string }[];
  empty?: ReactNode;
}) {
  const url = useUrlState();
  const label = useDemandPositionLabel();
  const q = (url.get("q") ?? "").trim().toLowerCase();
  const show = (SHOW.find((s) => s.id === url.get("show"))?.id ?? "all") as ShowId;
  const pos = url.get("pos");
  const demandId = url.get("demand");
  const [limit, setLimit] = useState(PAGE);
  const filterKey = `${q}|${show}|${pos}|${demandId}`;
  const [lastKey, setLastKey] = useState(filterKey);
  if (lastKey !== filterKey) {
    // New filters start from the first page again.
    setLastKey(filterKey);
    setLimit(PAGE);
  }

  const positionOptions = useMemo(() => {
    if (mode !== "demand") return [];
    const d = entries[0]?.demand;
    return (d?.positions ?? []).map((p) => ({ value: p.demand_position_id, label: label(p) }));
  }, [entries, label, mode]);

  // Search and position/demand narrow first; the chips then count within that.
  const base = useMemo(
    () =>
      entries.filter(
        (e) =>
          (!q || (e.applicant.name ?? "").toLowerCase().includes(q)) &&
          (!pos || e.applicant.demand_position_id === pos) &&
          (!demandId || e.demand.demand_id === demandId),
      ),
    [entries, q, pos, demandId],
  );
  const counts = useMemo(() => Object.fromEntries(SHOW.map((s) => [s.id, base.filter((e) => matchesShow(e, s.id)).length])) as Record<ShowId, number>, [base]);
  const shown = useMemo(
    () =>
      base
        .filter((e) => matchesShow(e, show))
        .sort((a, b) => rank(a) - rank(b) || (a.applicant.name ?? "").localeCompare(b.applicant.name ?? "")),
    [base, show],
  );

  const openId = url.get("candidate");
  const openOn = url.get("on");
  const open = openId ? (entries.find((e) => e.applicant.applicant_id === openId && (!openOn || e.demand.demand_id === openOn)) ?? null) : null;
  const openEntry = (e: CandidateEntry) => url.set({ candidate: e.applicant.applicant_id, on: mode === "all" ? e.demand.demand_id : null });

  const filters: FilterDef[] =
    mode === "demand"
      ? positionOptions.length > 1
        ? [{ key: "pos", label: "Position", options: positionOptions }]
        : []
      : demandOptions && demandOptions.length > 1
        ? [{ key: "demand", label: "Demand", options: demandOptions, searchable: demandOptions.length > 8 }]
        : [];

  if (isLoading) {
    return (
      <div className={gridClass} aria-busy aria-label="Loading candidates">
        {Array.from({ length: 6 }).map((_, i) => (
          <CandidateCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (!entries.length) {
    return <>{empty ?? <EmptyState icon={<Users />} title="No candidates yet" description="The agency has not shared candidates yet. They appear here as soon as they do." />}</>;
  }

  return (
    <div className="space-y-4">
      <FilterBar searchPlaceholder="Search candidates by name" filters={filters} resetKeys={["show"]} />

      <div role="tablist" aria-label="Show candidates" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {SHOW.map((s) => {
          const active = show === s.id;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => url.set({ show: s.id === "all" ? null : s.id })}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active ? "border-primary bg-primary-soft font-medium text-primary-soft-foreground" : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {s.label}
              <span className={cn("tabular text-xs", active ? "text-primary-soft-foreground/80" : "text-muted-foreground")}>{counts[s.id]}</span>
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <NoResults onClear={() => url.clear(["q", "show", "pos", "demand"])} />
      ) : (
        <>
          <div className={gridClass}>
            {shown.slice(0, limit).map((e) => (
              <CandidateCard key={`${e.demand.demand_id}:${e.applicant.applicant_id}`} entry={e} onOpen={openEntry} showDemand={mode === "all"} />
            ))}
          </div>
          <div className="flex flex-col items-center gap-2 pt-1 text-sm text-muted-foreground">
            <span className="tabular">
              Showing {Math.min(limit, shown.length)} of {shown.length}
            </span>
            {shown.length > limit && (
              <Button onClick={() => setLimit((n) => n + PAGE)}>Show more</Button>
            )}
          </div>
        </>
      )}

      <CandidateDrawer entry={open} onClose={() => url.set({ candidate: null, on: null })} />
    </div>
  );
}

const gridClass = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";

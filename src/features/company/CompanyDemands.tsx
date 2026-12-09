import { useMemo } from "react";
import { Link } from "react-router";
import { Briefcase, CalendarClock, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { DemandStatusPill, Pill } from "@/components/shared/Pills";
import { EmptyState, ErrorState, NoResults } from "@/components/shared/States";
import { CountryCell, PositionChips, SeatsBar } from "@/features/demands/cells";
import { isExpiredActive } from "@/features/demands/model";
import { useUrlState } from "@/hooks/useUrlState";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCompanyPortfolio, type DemandRow } from "./portfolio";

const STATUS_TABS = [
  { id: "ACTIVE", label: "Active" },
  { id: "COMPLETED", label: "Completed" },
  { id: "CANCELLED", label: "Cancelled" },
  { id: "all", label: "All" },
] as const;

/**
 * My demands for Company (spec 6.9): one card per demand with seats, selected count and status.
 * The API scopes GET /demands to the company. Active demands show first by default.
 */
export default function CompanyDemands() {
  const url = useUrlState();
  const p = useCompanyPortfolio();
  const q = (url.get("q") ?? "").trim().toLowerCase();
  const status = STATUS_TABS.find((s) => s.id === url.get("status"))?.id ?? "ACTIVE";

  const searched = useMemo(() => p.rows.filter((r) => !q || (r.demand.title ?? "").toLowerCase().includes(q)), [p.rows, q]);
  const counts = useMemo(
    () => Object.fromEntries(STATUS_TABS.map((s) => [s.id, s.id === "all" ? searched.length : searched.filter((r) => r.demand.status === s.id).length])),
    [searched],
  );
  const shown = searched.filter((r) => status === "all" || r.demand.status === status);

  return (
    <div className="space-y-5">
      <PageHeader title="My demands" description="Your job orders and how each one is filling." />

      {p.error ? (
        <ErrorState error={p.error} onRetry={p.refetch} />
      ) : p.isLoading ? (
        <div className={gridClass} aria-busy aria-label="Loading demands">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="space-y-3 p-4">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-6 w-40 rounded-full" />
              <Skeleton className="h-2 w-full" />
            </Card>
          ))}
        </div>
      ) : p.rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Briefcase />} title="No demands yet" description="When your agency records a demand for you, it shows here." />
        </Card>
      ) : (
        <>
          <FilterBar searchPlaceholder="Search demand title" resetKeys={["status"]} />
          <div role="tablist" aria-label="Demand status" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {STATUS_TABS.map((s) => {
              const active = status === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => url.set({ status: s.id === "ACTIVE" ? null : s.id })}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    active ? "border-primary bg-primary-soft font-medium text-primary-soft-foreground" : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {s.label}
                  <span className="tabular text-xs opacity-80">{counts[s.id]}</span>
                </button>
              );
            })}
          </div>
          {shown.length === 0 ? (
            <NoResults onClear={() => url.clear(["q", "status"])} />
          ) : (
            <div className={gridClass}>
              {shown.map((r) => (
                <CompanyDemandCard key={r.demand.demand_id} row={r} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const gridClass = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";

function CompanyDemandCard({ row: r }: { row: DemandRow }) {
  const d = r.demand;
  const expired = isExpiredActive(d);
  return (
    <Card className="relative flex min-w-0 flex-col gap-3 p-4 transition-shadow duration-150 hover:shadow-soft">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <Link
            to={`/demands/${d.demand_id}`}
            className="line-clamp-2 font-semibold after:absolute after:inset-0 after:content-[''] focus-visible:underline focus-visible:outline-none"
          >
            {d.title || "Untitled demand"}
          </Link>
          <div className="text-sm text-muted-foreground">
            <CountryCell value={d.country} />
          </div>
        </div>
        <DemandStatusPill status={d.status} />
      </div>

      <PositionChips demand={r.detail ?? d} />

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Selected</span>
          <span className="tabular">{r.selected == null ? "…" : `${r.selected} of ${r.seats} seats`}</span>
        </div>
        <SeatsBar filled={r.selected ?? 0} total={r.seats} className="[&>span]:hidden" />
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-3.5" />
          {r.candidates == null ? <Skeleton className="h-3.5 w-16" /> : `${r.candidates} candidate${r.candidates === 1 ? "" : "s"}`}
        </span>
        {r.toReview ? (
          <Pill tone="amber" className="relative z-10">
            {r.toReview} to review
          </Pill>
        ) : null}
        <span className={cn("ml-auto inline-flex items-center gap-1.5", expired && "text-destructive")}>
          <CalendarClock className="size-3.5" />
          {expired ? `Expired ${formatDate(d.expired_date)}` : d.expired_date ? `Until ${formatDate(d.expired_date)}` : "No end date"}
        </span>
      </div>
    </Card>
  );
}

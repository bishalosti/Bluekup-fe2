import { useMemo, type ReactNode } from "react";
import { useParams } from "react-router";
import { ChevronDown } from "lucide-react";
import { useDemand } from "@/api/queries";
import type { DemandDetail } from "@/api/types";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DemandStatusPill, Pill } from "@/components/shared/Pills";
import { ErrorState } from "@/components/shared/States";
import { CountryCell, SeatsBar } from "@/features/demands/cells";
import { GENDER_OPTIONS, filledSeats, isExpiredActive, totalSeats, useDemandPositionLabel } from "@/features/demands/model";
import { display, formatDate, formatMoney } from "@/lib/format";
import { CandidateGrid } from "./CandidateGrid";
import { isToReview, type CandidateEntry } from "./portfolio";

/**
 * Company demand page (spec 6.9): the candidate grid with Select and Reject on each card,
 * plus the demand's own details. One GET /demands/{id}; the cards load each applicant as they appear.
 */
export default function CompanyDemandPage() {
  const { demandId } = useParams();
  const q = useDemand(demandId);
  const d = q.data;

  const entries = useMemo<CandidateEntry[]>(() => (d ? d.applicants.map((applicant) => ({ applicant, demand: d })) : []), [d]);

  if (q.isLoading) return <PageSkeleton />;
  if (q.error || !d) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const live = d.applicants.filter((a) => !a.cancelled);
  const seats = totalSeats(d);
  const selected = filledSeats(d.applicants);
  const expired = isExpiredActive(d);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.02em]">{d.title || "Untitled demand"}</h1>
          <DemandStatusPill status={d.status} />
          {expired && (
            <Pill tone="red" dot={false}>
              Expired
            </Pill>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <CountryCell value={d.country} />
          <span>Received {formatDate(d.received_date)}</span>
          <span className={expired ? "text-destructive" : undefined}>Until {formatDate(d.expired_date)}</span>
        </div>
      </div>

      <Card className="grid grid-cols-2 gap-px overflow-hidden bg-border sm:grid-cols-4">
        <Stat label="Seats filled">
          <SeatsBar filled={selected} total={seats} className="pt-1" />
        </Stat>
        <Stat label="Candidates" value={live.length} />
        <Stat label="To review" value={live.filter(isToReview).length} accent />
        <Stat label="Selected" value={selected} />
      </Card>

      {d.status !== "ACTIVE" && (
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          This demand is {d.status === "COMPLETED" ? "completed" : "cancelled"}, so decisions are closed. You can still view candidates and download CVs.
        </p>
      )}

      <section aria-labelledby="candidates-h" className="space-y-3">
        <h2 id="candidates-h" className="text-[15px] font-semibold">
          Candidates
        </h2>
        <CandidateGrid entries={entries} mode="demand" />
      </section>

      <DemandDetails demand={d} />
    </div>
  );
}

function Stat({ label, value, accent, children }: { label: string; value?: number; accent?: boolean; children?: ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5 bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      {children ?? <p className={`tabular text-xl font-semibold ${accent && value ? "text-status-amber-fg" : ""}`}>{value}</p>}
    </div>
  );
}

/** What the company asked for. Collapsed by default so candidates come first. */
function DemandDetails({ demand: d }: { demand: DemandDetail }) {
  const label = useDemandPositionLabel();
  const texts = [
    { label: "Job details", value: d.description },
    { label: "Requirements", value: d.requirements },
    { label: "Benefits", value: d.benefits },
  ].filter((t) => t.value?.trim());
  return (
    <details className="group rounded-[var(--radius-card)] border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
        Demand details
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-5 border-t px-4 py-4">
        <div className="space-y-2">
          <h3 className="text-[13px] font-semibold text-muted-foreground">Positions</h3>
          <ul className="divide-y rounded-md border">
            {d.positions.map((p) => {
              const gender = GENDER_OPTIONS.find((g) => g.value === (p.gender ?? "ANY"))?.label;
              const age = p.min_age || p.max_age ? `Age ${p.min_age ?? "any"} to ${p.max_age ?? "any"}` : null;
              return (
                <li key={p.demand_position_id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2.5 text-sm">
                  <span className="font-medium">
                    {label(p)} <span className="tabular font-normal text-muted-foreground">× {p.open_positions ?? "—"}</span>
                  </span>
                  <span className="text-muted-foreground">
                    {[p.salary ? `${formatMoney(p.salary, p.currency)}/month` : null, p.period_in_months ? `${p.period_in_months} months` : null, gender && gender !== "Any" ? gender : null, age]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Category</dt>
            <dd>{display(d.category)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Working hours</dt>
            <dd>{d.working_hours ? `${d.working_hours} per day` : "—"}</dd>
          </div>
        </dl>
        {texts.map((t) => (
          <div key={t.label} className="space-y-1">
            <h3 className="text-[13px] font-semibold text-muted-foreground">{t.label}</h3>
            <p className="text-sm whitespace-pre-line">{t.value}</p>
          </div>
        ))}
      </div>
    </details>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-5" aria-busy aria-label="Loading demand">
      <div className="space-y-2">
        <Skeleton className="h-7 w-72 max-w-full" />
        <Skeleton className="h-4 w-56" />
      </div>
      <Skeleton className="h-20 w-full rounded-[var(--radius-card)]" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-44 rounded-[var(--radius-card)]" />
        ))}
      </div>
    </div>
  );
}

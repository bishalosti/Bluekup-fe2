import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight, Briefcase, CheckCircle2, Hourglass, Plane } from "lucide-react";
import { useOwnManpower } from "@/api/queries";
import { useSessionUser } from "@/auth/session";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/PageHeader";
import { DemandStatusPill } from "@/components/shared/Pills";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { CountryCell, SeatsBar } from "@/features/demands/cells";
import { isExpiredActive } from "@/features/demands/model";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isOpenDemand, useCompanyPortfolio, type DemandRow } from "./portfolio";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/**
 * Company home (spec 6.9). Built from GET /demands and GET /demands/{id} (F12):
 * /users/me/dashboard returns zeros for Company, so it is never called.
 */
export default function CompanyHome() {
  const user = useSessionUser();
  const tenant = useOwnManpower();
  const p = useCompanyPortfolio();
  const first = user?.name?.split(" ")[0];

  const open = p.rows.filter((r) => isOpenDemand(r.demand));
  const rest = p.rows.filter((r) => !isOpenDemand(r.demand));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}${first ? `, ${first}` : ""}`}
        description={
          <span>
            {formatDate(new Date())}
            {tenant.data?.name ? <span> · Recruiting with {tenant.data.name}</span> : null}
          </span>
        }
      />

      {p.error ? (
        <ErrorState error={p.error} onRetry={p.refetch} />
      ) : (
        <>
          <section aria-label="Overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi to="/demands?status=ACTIVE" label="Active demands" value={p.counts.activeDemands} icon={<Briefcase />} loading={p.isLoading} />
            <Kpi
              to="/applicants?show=review"
              label="Candidates to review"
              value={p.counts.toReview}
              icon={<Hourglass />}
              loading={p.isLoading}
              tone="amber"
              hint="Waiting for your decision"
              highlight={p.counts.toReview > 0}
            />
            <Kpi to="/applicants?show=selected" label="Selected" value={p.counts.selected} icon={<CheckCircle2 />} loading={p.isLoading} tone="green" />
            <Kpi to="/applicants?show=deployed" label="Deployed" value={p.counts.deployed} icon={<Plane />} loading={p.isLoading} tone="blue" hint="Arrived or on their way" />
          </section>

          <section className="space-y-3" aria-labelledby="my-demands">
            <div className="flex items-center justify-between gap-3">
              <h2 id="my-demands" className="text-[15px] font-semibold">
                My demands
              </h2>
              {p.rows.length > 0 && (
                <Link to="/demands" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                  View all <ArrowRight className="size-3.5" />
                </Link>
              )}
            </div>
            {p.isLoading ? (
              <Card className="divide-y">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="space-y-2 p-4">
                    <Skeleton className="h-4 w-56" />
                    <Skeleton className="h-3.5 w-40" />
                  </div>
                ))}
              </Card>
            ) : p.rows.length === 0 ? (
              <Card>
                <EmptyState icon={<Briefcase />} title="No demands yet" description="When your agency records a demand for you, it shows here with its candidates." />
              </Card>
            ) : (
              <Card className="divide-y overflow-hidden">
                {[...open, ...rest].slice(0, 8).map((r) => (
                  <DemandLine key={r.demand.demand_id} row={r} />
                ))}
              </Card>
            )}
          </section>
        </>
      )}
    </div>
  );
}

const toneClass = {
  default: "bg-primary-soft text-primary-soft-foreground",
  amber: "bg-status-amber-bg text-status-amber-fg",
  green: "bg-status-green-bg text-status-green-fg",
  blue: "bg-status-blue-bg text-status-blue-fg",
};

function Kpi({
  to,
  label,
  value,
  icon,
  loading,
  tone = "default",
  hint,
  highlight,
}: {
  to: string;
  label: string;
  value: number;
  icon: ReactNode;
  loading?: boolean;
  tone?: keyof typeof toneClass;
  hint?: string;
  highlight?: boolean;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "group rounded-[var(--radius-card)] border bg-card p-4 transition-shadow duration-150 hover:shadow-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        highlight && "border-status-amber-dot/50",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] leading-tight text-muted-foreground">{label}</span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4", toneClass[tone])}>{icon}</span>
      </div>
      {loading ? <Skeleton className="mt-2 h-8 w-12" /> : <p className="tabular mt-1 text-[28px] leading-9 font-semibold tracking-[-0.02em]">{value}</p>}
      {hint && <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{hint}</p>}
    </Link>
  );
}

function DemandLine({ row: r }: { row: DemandRow }) {
  const d = r.demand;
  return (
    <Link
      to={`/demands/${d.demand_id}`}
      className="flex flex-col gap-2 p-4 transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none sm:flex-row sm:items-center sm:gap-4"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-medium">{d.title || "Untitled demand"}</span>
          <DemandStatusPill status={d.status} />
          {isExpiredActive(d) && <span className="text-xs font-medium text-destructive">Expired {formatDate(d.expired_date)}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <CountryCell value={d.country} />
          {r.candidates == null ? (
            <Skeleton className="h-3.5 w-28" />
          ) : (
            <span>
              {r.candidates} candidate{r.candidates === 1 ? "" : "s"}
              {r.toReview ? <span className="font-medium text-status-amber-fg"> · {r.toReview} to review</span> : null}
            </span>
          )}
        </div>
      </div>
      <SeatsBar filled={r.selected} total={r.seats} className="sm:w-44" />
    </Link>
  );
}

import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useQueries } from "@tanstack/react-query";
import { addDays, differenceInCalendarDays, format, isToday, isTomorrow } from "date-fns";
import { AlertTriangle, ArrowRight, Briefcase, CalendarX2, Clock, IdCard, Plane, ShieldAlert, UsersRound } from "lucide-react";
import * as ep from "@/api/endpoints";
import { keys, staleTimes } from "@/api/keys";
import { useDashboard, useDemandsList, useEventsRange, useOwnManpower, useReportAll, useSearchAll } from "@/api/queries";
import type { ApplicantDemandStatus, CalendarEvent, Dashboard } from "@/api/types";
import { useSessionUser } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/shared/PageHeader";
import { ErrorState } from "@/components/shared/States";
import { ApplicantQuickView } from "@/features/applicants/ApplicantQuickView";
import { EventRow, eventKey, useEventLabels } from "@/features/calendar/events";
import { CountryCell, SeatsBar } from "@/features/demands/cells";
import { filledSeats, isExpiredActive, totalSeats } from "@/features/demands/model";
import { formatDate, formatNumber, parseDate, toApiDate } from "@/lib/format";
import { STAGES, STAGE_BY_ID, type StageId } from "@/lib/status";
import { cn } from "@/lib/utils";

/**
 * Home for Admin, Super Agency and Agency (spec 6.2). Counts come from /users/me/dashboard only, so they
 * match Insights; every card says what it counts (F13). No date filter: the API ignores it (F11).
 * The API counts demand applications (one per applicant per demand), and the cards say so.
 */
export default function StaffHome() {
  const user = useSessionUser();
  const tenant = useOwnManpower();
  const dash = useDashboard();
  const first = user?.name?.split(" ")[0];
  const h = new Date().getHours();
  const greeting = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting}${first ? `, ${first}` : ""}`}
        description={
          <span>
            {formatDate(new Date())}
            {tenant.data?.name ? <span> · {tenant.data.name}</span> : null}
          </span>
        }
      />
      {dash.error ? <ErrorState error={dash.error} onRetry={() => dash.refetch()} /> : <Kpis data={dash.data} loading={dash.isLoading} />}
      {!dash.error && <PipelineBar data={dash.data} loading={dash.isLoading} />}
      <div className="grid gap-5 lg:grid-cols-5">
        <Agenda className="lg:col-span-3" />
        <Attention className="lg:col-span-2" />
      </div>
      <RecentDemands />
    </div>
  );
}

/* ---------- KPIs ---------- */

const stageStatuses = (ids: StageId[]) => ids.flatMap((id) => STAGE_BY_ID[id].statuses);
const PIPELINE_STAGES: StageId[] = ["intake", "offer", "visa", "pcc", "travel"];
const sumOf = (d: Dashboard | undefined, statuses: ApplicantDemandStatus[]) => statuses.reduce((n, s) => n + (d?.applicant_status_counts[s] ?? 0), 0);
const stageQuery = (ids: StageId[]) => ids.map((id) => `stage=${id}`).join("&");

function Kpis({ data, loading }: { data?: Dashboard; loading: boolean }) {
  return (
    <section aria-label="Key figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi to="/demands?status=ACTIVE" label="Active demands" value={data?.active_demands} loading={loading} icon={<Briefcase />} counts="Demands with status Active" />
      <Kpi
        to={`/reports?${stageQuery(PIPELINE_STAGES)}`}
        label="In pipeline"
        value={sumOf(data, stageStatuses(PIPELINE_STAGES))}
        loading={loading}
        icon={<UsersRound />}
        counts="Applications from Intake to Travel"
      />
      <Kpi
        to="/reports?stage=deployed"
        label="Deployed"
        value={sumOf(data, stageStatuses(["deployed"]))}
        loading={loading}
        icon={<Plane />}
        tone="green"
        counts="Applications deployed, all time"
      />
      <Kpi
        to="/reports?stage=exceptions"
        label="Needs attention"
        value={sumOf(data, stageStatuses(["exceptions"]))}
        loading={loading}
        icon={<AlertTriangle />}
        tone="red"
        counts="Applications in an exception status"
      />
    </section>
  );
}

const KPI_TONE = {
  default: "bg-primary-soft text-primary-soft-foreground",
  green: "bg-status-green-bg text-status-green-fg",
  red: "bg-status-red-bg text-status-red-fg",
};

function Kpi({
  to,
  label,
  value,
  loading,
  icon,
  counts,
  tone = "default",
}: {
  to: string;
  label: string;
  value?: number;
  loading: boolean;
  icon: ReactNode;
  counts: string;
  tone?: keyof typeof KPI_TONE;
}) {
  return (
    <Link
      to={to}
      className="group rounded-[var(--radius-card)] border bg-card p-4 transition-shadow duration-150 hover:shadow-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] text-muted-foreground">{label}</span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4", KPI_TONE[tone])}>{icon}</span>
      </div>
      {loading ? <Skeleton className="mt-2 h-8 w-14" /> : <p className="tabular mt-1 text-[28px] leading-9 font-semibold tracking-[-0.02em]">{formatNumber(value ?? 0)}</p>}
      <p className="mt-0.5 text-xs text-muted-foreground">{counts}</p>
    </Link>
  );
}

/* ---------- Pipeline by stage ---------- */

const DOT: Record<string, string> = {
  grey: "bg-status-grey-dot",
  blue: "bg-status-blue-dot",
  violet: "bg-status-violet-dot",
  amber: "bg-status-amber-dot",
  green: "bg-status-green-dot",
  red: "bg-status-red-dot",
};

/** Stacked bar by stage (spec 2.4 colours). The legend doubles as the table of values. */
function PipelineBar({ data, loading }: { data?: Dashboard; loading: boolean }) {
  const rows = STAGES.map((s) => ({ stage: s, count: sumOf(data, s.statuses) }));
  const total = rows.reduce((n, r) => n + r.count, 0);
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[15px] font-semibold">Pipeline by stage</h2>
        <p className="text-xs text-muted-foreground">{loading ? " " : `${formatNumber(total)} applications by current status. Select a stage to see who is in it.`}</p>
      </div>
      {loading ? (
        <Skeleton className="h-3 w-full rounded-full" />
      ) : total === 0 ? (
        <p className="text-sm text-muted-foreground">No applications yet.</p>
      ) : (
        <div className="flex h-2.5 w-full gap-[3px]" role="img" aria-label={rows.map((r) => `${r.stage.label} ${r.count}`).join(", ")}>
          {rows
            .filter((r) => r.count > 0)
            .map((r) => (
              <Tooltip key={r.stage.id} content={`${r.stage.label}: ${formatNumber(r.count)} (${Math.round((r.count / total) * 100)}%)`}>
                <Link
                  to={`/reports?stage=${r.stage.id}`}
                  aria-label={`${r.stage.label}, ${r.count} applications`}
                  className={cn("h-full min-w-1 first:rounded-l-full last:rounded-r-full transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", DOT[r.stage.tone])}
                  style={{ flexGrow: r.count, flexBasis: 0 }}
                />
              </Tooltip>
            ))}
        </div>
      )}
      <ul className="-mx-1 grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-7">
        {rows.map((r) => (
          <li key={r.stage.id} className="min-w-0">
            <Link
              to={`/reports?stage=${r.stage.id}`}
              className="flex flex-col gap-1 rounded-[var(--radius-control)] px-2.5 py-2 transition-colors duration-150 hover:bg-accent"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                <span className={cn("size-2 shrink-0 rounded-full", DOT[r.stage.tone])} aria-hidden />
                <span className="truncate" title={r.stage.label}>{r.stage.label}</span>
              </span>
              <span className="tabular text-lg leading-none font-semibold tracking-[-0.01em]">{loading ? "…" : formatNumber(r.count)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- Today and this week ---------- */

function Agenda({ className }: { className?: string }) {
  const today = new Date();
  const from = toApiDate(today);
  const to = toApiDate(addDays(today, 6));
  const q = useEventsRange({ from_date: from, to_date: to }, { cap: 300 });
  const labels = useEventLabels();
  const [open, setOpen] = useState<string | null>(null);

  const days = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of q.data ?? []) map.set(e.event_date, [...(map.get(e.event_date) ?? []), e]);
    return [...map].sort(([a], [b]) => a.localeCompare(b));
  }, [q.data]);

  const dayLabel = (d: string) => {
    const date = parseDate(d)!;
    return isToday(date) ? "Today" : isTomorrow(date) ? "Tomorrow" : format(date, "EEEE d MMM");
  };

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">Today and this week</h2>
          <p className="text-xs text-muted-foreground">Flights, interviews, appointments and PCC dates, next 7 days</p>
        </div>
        <Link to="/calendar" className="inline-flex shrink-0 items-center gap-1 text-sm text-primary hover:underline">
          Calendar <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <div className="max-h-[420px] flex-1 overflow-y-auto p-2">
        {q.isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2.5">
              <Skeleton className="size-8 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-36" />
                <Skeleton className="h-3 w-52" />
              </div>
            </div>
          ))
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} compact />
        ) : days.length === 0 ? (
          <p className="px-3 py-10 text-center text-sm text-muted-foreground">Nothing scheduled in the next 7 days.</p>
        ) : (
          days.map(([d, events]) => (
            <section key={d} aria-label={dayLabel(d)}>
              <h3 className="sticky top-0 z-10 flex items-center justify-between bg-card px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground">
                <span>{dayLabel(d)}</span>
                <span className="tabular font-normal">{events.length}</span>
              </h3>
              {events.map((e, i) => (
                <EventRow key={eventKey(e, i)} event={e} labels={labels} onOpen={(ev) => setOpen(ev.applicant_id)} />
              ))}
            </section>
          ))
        )}
      </div>
      <ApplicantQuickView applicantId={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

/* ---------- Attention ---------- */

const SCAN_CAP = 500;

interface AttentionItem {
  key: string;
  label: string;
  sub: string;
  to: string;
}

/**
 * Attention list (spec 6.2), computed from loaded data:
 * passports expiring within 6 months and PCC past expiry come from the report (latest 500 applications),
 * PCC expired and appointment missed statuses from the search, expired demands from the Active demands list.
 */
function Attention({ className }: { className?: string }) {
  const can = useCan();
  const report = useReportAll({}, SCAN_CAP);
  const exceptions = useSearchAll({ status: ["PCC_EXPIRED", "APPOINTMENT_MISSED"] }, { cap: 300 });
  const demands = useDemandsList({ status: ["ACTIVE"], limit: 100 });
  const today = toApiDate(new Date());
  const soon = toApiDate(addDays(new Date(), 182));

  const groups = useMemo(() => {
    const rows = report.data?.items ?? [];
    const passports = new Map<string, AttentionItem>();
    for (const r of rows) {
      if (!r.pp_expiry_date || r.pp_expiry_date > soon || passports.has(r.applicant_id)) continue;
      const expired = r.pp_expiry_date < today;
      passports.set(r.applicant_id, {
        key: r.applicant_id,
        label: r.name || "Applicant",
        sub: expired ? `Passport expired ${formatDate(r.pp_expiry_date)}` : `Passport expires ${formatDate(r.pp_expiry_date)} (${differenceInCalendarDays(parseDate(r.pp_expiry_date)!, new Date())} days)`,
        to: `/applicants/${r.applicant_id}`,
      });
    }
    const pcc = new Map<string, AttentionItem>();
    for (const s of exceptions.data ?? [])
      if (s.status === "PCC_EXPIRED")
        pcc.set(`${s.applicant_id}:${s.demand_id}`, { key: `${s.applicant_id}:${s.demand_id}`, label: s.name || "Applicant", sub: `Status PCC expired · ${s.demand_title ?? "Demand"}`, to: `/applicants/${s.applicant_id}` });
    for (const r of rows)
      if (r.pcc_expiry_date && r.pcc_expiry_date < today && ![...pcc.keys()].some((k) => k.startsWith(`${r.applicant_id}:`)))
        pcc.set(`${r.applicant_id}:${r.demand_name}`, { key: `${r.applicant_id}:${r.demand_name}`, label: r.name || "Applicant", sub: `PCC expired ${formatDate(r.pcc_expiry_date)} · ${r.demand_name ?? "Demand"}`, to: `/applicants/${r.applicant_id}` });
    const missed = (exceptions.data ?? [])
      .filter((s) => s.status === "APPOINTMENT_MISSED")
      .map((s) => ({ key: `${s.applicant_id}:${s.demand_id}`, label: s.name || "Applicant", sub: s.demand_title ?? "Demand", to: `/applicants/${s.applicant_id}` }));
    const expiredDemands = demands.items
      .filter(isExpiredActive)
      .map((d) => ({ key: d.demand_id, label: d.title || "Untitled demand", sub: `Expired ${formatDate(d.expired_date)}, still Active`, to: `/demands/${d.demand_id}` }));
    return [
      { id: "passports", title: "Passports expiring within 6 months", icon: <IdCard />, items: [...passports.values()].sort((a, b) => a.sub.localeCompare(b.sub)), all: null as string | null },
      { id: "pcc", title: "PCC expired", icon: <ShieldAlert />, items: [...pcc.values()], all: "/reports?status=PCC_EXPIRED&preset=visa" },
      { id: "missed", title: "Appointment missed", icon: <CalendarX2 />, items: missed, all: "/reports?status=APPOINTMENT_MISSED&preset=travel" },
      { id: "demands", title: "Expired demands still Active", icon: <Clock />, items: expiredDemands, all: "/demands?status=ACTIVE" },
    ];
  }, [report.data, exceptions.data, demands.items, today, soon]);

  const loading = report.isLoading || exceptions.isLoading || demands.isLoading;
  const error = report.error ?? exceptions.error ?? demands.error;
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  if (!can("applicant.search")) return null;
  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="border-b px-5 py-3.5">
        <h2 className="text-[15px] font-semibold">Needs attention</h2>
        <p className="text-xs text-muted-foreground">
          {report.data?.capped ? `Passport and PCC dates checked on the latest ${SCAN_CAP} applications` : "Checked across all applications"}
        </p>
      </div>
      <div className="max-h-[420px] flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState error={error} compact onRetry={() => (report.refetch(), exceptions.refetch(), demands.refetch())} />
        ) : total === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">Nothing needs attention right now.</p>
        ) : (
          <ul className="divide-y">
            {groups.map((g) => (
              <AttentionGroup key={g.id} {...g} />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function AttentionGroup({ title, icon, items, all }: { title: string; icon: ReactNode; items: AttentionItem[]; all: string | null }) {
  const [more, setMore] = useState(false);
  const shown = more ? items : items.slice(0, 3);
  return (
    <li className="px-5 py-3">
      <div className="flex items-center gap-2">
        <span className={cn("[&_svg]:size-4", items.length ? "text-status-red-fg" : "text-muted-foreground")}>{icon}</span>
        <span className="min-w-0 truncate text-sm font-medium">{title}</span>
        <span className={cn("tabular ml-auto shrink-0 text-sm", items.length ? "font-semibold text-status-red-fg" : "text-muted-foreground")}>{items.length}</span>
      </div>
      {items.length > 0 && (
        <ul className="mt-1.5 min-w-0 space-y-0.5 pl-6">
          {shown.map((it) => (
            <li key={it.key}>
              <Link to={it.to} title={`${it.label} · ${it.sub}`} className="-mx-2 flex min-w-0 flex-col rounded-[var(--radius-control)] px-2 py-1.5 transition-colors duration-150 hover:bg-accent">
                <span className="truncate text-sm font-medium">{it.label}</span>
                <span className="truncate text-xs text-muted-foreground">{it.sub}</span>
              </Link>
            </li>
          ))}
          {(items.length > 3 || all) && (
            <li className="flex gap-3 pt-1 text-xs">
              {items.length > 3 && (
                <button type="button" className="text-primary hover:underline" onClick={() => setMore((m) => !m)}>
                  {more ? "Show less" : `Show all ${items.length}`}
                </button>
              )}
              {all && (
                <Link to={all} className="text-primary hover:underline">
                  Open in Reports
                </Link>
              )}
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

/* ---------- Recent demands ---------- */

function RecentDemands() {
  const list = useDemandsList({ status: ["ACTIVE"], limit: 100 });
  const recent = useMemo(
    () => [...list.items].sort((a, b) => (b.received_date ?? b.created_at ?? "").localeCompare(a.received_date ?? a.created_at ?? "")).slice(0, 5),
    [list.items],
  );
  const details = useQueries({
    queries: recent.map((d) => ({ queryKey: keys.demand(d.demand_id), queryFn: () => ep.demands.get(d.demand_id), staleTime: staleTimes.demand })),
  });

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">Recent demands</h2>
          <p className="text-xs text-muted-foreground">5 most recent Active demands. Fill = selected applicants of total seats</p>
        </div>
        <Link to="/demands" className="inline-flex shrink-0 items-center gap-1 text-sm text-primary hover:underline">
          All demands <ArrowRight className="size-3.5" />
        </Link>
      </div>
      {list.isLoading ? (
        <div className="space-y-3 p-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : list.error ? (
        <ErrorState error={list.error} compact onRetry={() => list.refetch()} />
      ) : recent.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">No active demands.</p>
      ) : (
        <ul className="divide-y">
          {recent.map((d, i) => {
            const detail = details[i]?.data;
            return (
              <li key={d.demand_id}>
                <Link
                  to={`/demands/${d.demand_id}`}
                  className="flex flex-col gap-2 px-5 py-3 transition-colors hover:bg-accent/60 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{d.title || "Untitled demand"}</p>
                    <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                      <CountryCell value={d.country} />
                      <span>Received {formatDate(d.received_date)}</span>
                      {isExpiredActive(d) && <span className="text-destructive">Expired {formatDate(d.expired_date)}</span>}
                    </div>
                  </div>
                  <SeatsBar filled={detail ? filledSeats(detail.applicants) : null} total={totalSeats(detail ?? d)} className="sm:w-48" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

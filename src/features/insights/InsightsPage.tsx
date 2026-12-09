import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useAgencyStatusCounts, useApplicantsPerUser } from "@/api/queries";
import type { AgencyStatusCounts, ApplicantDemandStatus } from "@/api/types";
import { useRole, useSessionUser } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/shared/PageHeader";
import { ErrorState } from "@/components/shared/States";
import { agencyLabel } from "@/features/applicants/model";
import { formatNumber } from "@/lib/format";
import { STAGES, STATUS_LABELS, type Stage, type StageId } from "@/lib/status";
import { cn } from "@/lib/utils";

/**
 * Insights (spec 6.12). Admin and Super Agency see every agency; Agency sees its own only (the API scopes
 * it, and rows for other agencies are dropped here as well). Hidden for Super Admin and Company (page.insights).
 */
export default function InsightsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Insights" description="Where applications stand per agency, and who is adding applicants." />
      <AgencyHeatmap />
      <ApplicantsPerUser />
    </div>
  );
}

/** Real agency ids only: head office rows have none, and Reports cannot filter on them. */
const realAgency = (id?: string | null) => (id && id !== "N/A" && id !== "headquarter" ? id : null);

function useOwnScope<T extends { agency_id?: string | null }>(rows: T[] | undefined) {
  const role = useRole();
  const user = useSessionUser();
  return useMemo(() => (role === "agency" && user?.agencyId ? (rows ?? []).filter((r) => r.agency_id === user.agencyId) : (rows ?? [])), [rows, role, user?.agencyId]);
}

/* ---------- Agency status heatmap ---------- */

type Col = { key: string; label: string; stage: Stage; statuses: ApplicantDemandStatus[]; isStage: boolean };

/** Sequential scale: one hue (primary), light to dark, five steps. Zero stays empty. */
const STEPS = [14, 28, 46, 68, 100];
function cellStyle(n: number, max: number) {
  if (!n || !max) return undefined;
  const i = Math.min(STEPS.length - 1, Math.floor((n / max) * STEPS.length - 1e-9));
  return {
    background: `color-mix(in oklab, var(--primary) ${STEPS[i]}%, var(--card))`,
    color: i === STEPS.length - 1 ? "var(--primary-foreground)" : undefined,
  };
}

function AgencyHeatmap() {
  const q = useAgencyStatusCounts();
  const agencies = useOwnScope(q.data?.agencies);
  const [open, setOpen] = useState<Set<StageId>>(new Set());
  const toggle = (id: StageId) => setOpen((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));

  const cols = useMemo<Col[]>(
    () =>
      STAGES.flatMap((stage) => [
        { key: stage.id, label: stage.label, stage, statuses: stage.statuses, isStage: true },
        ...(open.has(stage.id) ? stage.statuses.map((s) => ({ key: s, label: STATUS_LABELS[s], stage, statuses: [s], isStage: false })) : []),
      ]),
    [open],
  );

  const sum = (a: AgencyStatusCounts["agencies"][number], statuses: ApplicantDemandStatus[]) => statuses.reduce((n, s) => n + (a.status_counts[s] ?? 0), 0);
  const rows = useMemo(
    () =>
      agencies
        .map((a) => ({ a, total: STAGES.reduce((n, st) => n + sum(a, st.statuses), 0) }))
        .sort((x, y) => y.total - x.total),
    [agencies],
  );
  const colTotal = (c: Col) => rows.reduce((n, r) => n + sum(r.a, c.statuses), 0);
  const grand = rows.reduce((n, r) => n + r.total, 0);
  // One scale per level, so stage cells and status cells are each compared with their own kind.
  const maxStage = Math.max(0, ...rows.flatMap((r) => STAGES.map((st) => sum(r.a, st.statuses))));
  const maxStatus = Math.max(0, ...rows.flatMap((r) => STAGES.flatMap((st) => st.statuses.map((s) => r.a.status_counts[s] ?? 0))));

  const href = (agencyId: string | null, c: Col) => {
    const p = new URLSearchParams();
    if (agencyId) p.set("agency", agencyId);
    if (c.isStage) p.set("stage", c.stage.id);
    else p.set("status", c.statuses[0]);
    return `/reports?${p}`;
  };

  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b px-5 py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">Agency status</h2>
          <p className="text-xs text-muted-foreground">
            Applications (one per applicant per demand) by current status. Totals match Home. Select a cell to open those applications in Reports.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Legend />
          <Button variant="ghost" size="sm" onClick={() => setOpen(open.size === STAGES.length ? new Set() : new Set(STAGES.map((s) => s.id)))}>
            {open.size === STAGES.length ? "Collapse all" : "Expand all"}
          </Button>
        </div>
      </div>
      {q.isLoading ? (
        <div className="space-y-2 p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} compact />
      ) : rows.length === 0 ? (
        <p className="px-5 py-12 text-center text-sm text-muted-foreground">No applications yet.</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 min-w-44 border-b bg-card px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                  Agency
                </th>
                {cols.map((c) =>
                  c.isStage ? (
                    <th key={c.key} scope="col" className="border-b px-1 py-2 text-xs font-medium text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => toggle(c.stage.id)}
                        aria-expanded={open.has(c.stage.id)}
                        className="mx-auto inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 whitespace-nowrap hover:bg-accent hover:text-foreground"
                      >
                        {open.has(c.stage.id) ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                        {c.label}
                      </button>
                    </th>
                  ) : (
                    <th key={c.key} scope="col" className="max-w-24 border-b bg-muted/40 px-1 py-2 text-[11px] leading-tight font-normal text-muted-foreground">
                      {c.label}
                    </th>
                  ),
                )}
                <th scope="col" className="border-b border-l px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ a, total }) => {
                const agencyId = realAgency(a.agency_id);
                return (
                  <tr key={a.agency_id}>
                    <th scope="row" className="sticky left-0 z-10 border-b bg-card px-4 py-1 text-left font-medium whitespace-nowrap">
                      {agencyLabel(a.agency_name)}
                    </th>
                    {cols.map((c) => {
                      const n = sum(a, c.statuses);
                      const label = `${agencyLabel(a.agency_name)}, ${c.label}: ${formatNumber(n)} applications`;
                      const style = cellStyle(n, c.isStage ? maxStage : maxStatus);
                      const inner = (
                        <span className="tabular grid h-8 min-w-12 place-items-center rounded-[4px] text-[13px]" style={style}>
                          {n ? formatNumber(n) : <span className="text-muted-foreground/60">·</span>}
                        </span>
                      );
                      return (
                        <td key={c.key} className={cn("border-b p-[2px]", !c.isStage && "bg-muted/40")}>
                          {n && agencyId ? (
                            <Tooltip content={`${label}. Open in Reports`}>
                              <Link to={href(agencyId, c)} aria-label={`${label}. Open in Reports`} className="block rounded-[4px] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring">
                                {inner}
                              </Link>
                            </Tooltip>
                          ) : (
                            <Tooltip content={n ? `${label}. Head office rows cannot be filtered in Reports` : label}>
                              <span aria-label={label} className="block">
                                {inner}
                              </span>
                            </Tooltip>
                          )}
                        </td>
                      );
                    })}
                    <td className="tabular border-b border-l px-3 text-right font-semibold">{formatNumber(total)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="sticky left-0 z-10 bg-card px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                  Total
                </th>
                {cols.map((c) => {
                  const n = colTotal(c);
                  return (
                    <td key={c.key} className={cn("tabular px-1 py-2 text-center font-semibold", !c.isStage && "bg-muted/40 font-medium")}>
                      {n ? (
                        <Link to={href(null, c)} className="rounded-sm hover:underline" aria-label={`All agencies, ${c.label}: ${n} applications. Open in Reports`}>
                          {formatNumber(n)}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </td>
                  );
                })}
                <td className="tabular border-l px-3 py-2 text-right font-semibold">{formatNumber(grand)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}

function Legend() {
  return (
    <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex" aria-hidden>
      <span>Fewer</span>
      {STEPS.map((s) => (
        <span key={s} className="size-3 rounded-[3px]" style={{ background: `color-mix(in oklab, var(--primary) ${s}%, var(--card))` }} />
      ))}
      <span>More</span>
    </div>
  );
}

/* ---------- Applicants per user ---------- */

function ApplicantsPerUser() {
  const q = useApplicantsPerUser();
  const agencies = useOwnScope(q.data?.agencies);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const sorted = useMemo(() => [...agencies].sort((a, b) => b.total_count - a.total_count), [agencies]);
  const max = Math.max(1, ...sorted.map((a) => a.total_count));
  const total = sorted.reduce((n, a) => n + a.total_count, 0);
  const single = sorted.length === 1;

  return (
    <Card>
      <div className="border-b px-5 py-3.5">
        <h2 className="text-[15px] font-semibold">Applicants per user</h2>
        <p className="text-xs text-muted-foreground">
          Applicants (people, not applications) by the agency and user who added them. {formatNumber(total)} applicants in all.
        </p>
      </div>
      {q.isLoading ? (
        <div className="space-y-3 p-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} compact />
      ) : sorted.length === 0 ? (
        <p className="px-5 py-12 text-center text-sm text-muted-foreground">No applicants yet.</p>
      ) : (
        <ul className="divide-y">
          {sorted.map((a) => {
            const id = a.agency_id ?? a.agency_name;
            const expanded = single || open.has(id);
            const users = [...a.users].sort((x, y) => y.count - x.count);
            const userMax = Math.max(1, ...users.map((u) => u.count));
            return (
              <li key={id} className="px-5 py-3">
                <button
                  type="button"
                  onClick={() => setOpen((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])))}
                  aria-expanded={expanded}
                  disabled={single}
                  className="grid w-full grid-cols-[1rem_minmax(8rem,14rem)_1fr_3.5rem] items-center gap-3 rounded-md text-left disabled:cursor-default"
                >
                  {single ? <span /> : expanded ? <ChevronDown className="size-4 text-muted-foreground" /> : <ChevronRight className="size-4 text-muted-foreground" />}
                  <span className="truncate font-medium">{agencyLabel(a.agency_name)}</span>
                  <Bar value={a.total_count} max={max} label={`${agencyLabel(a.agency_name)}: ${a.total_count} applicants, ${users.length} users`} />
                  <span className="tabular text-right font-semibold">{formatNumber(a.total_count)}</span>
                </button>
                {expanded && (
                  <ul className="mt-2 space-y-1.5" aria-label={`Users at ${agencyLabel(a.agency_name)}`}>
                    {users.length === 0 && <li className="pl-7 text-sm text-muted-foreground">No users recorded.</li>}
                    {users.map((u, i) => {
                      const name = u.referenced_by && u.referenced_by !== "N/A" ? u.referenced_by : "Not recorded";
                      return (
                        <li key={`${name}-${i}`} className="grid grid-cols-[1rem_minmax(8rem,14rem)_1fr_3.5rem] items-center gap-3 text-sm">
                          <span />
                          <span className="truncate pl-3 text-muted-foreground">{name}</span>
                          <Bar value={u.count} max={single ? userMax : max} label={`${name}: ${u.count} applicants`} subtle />
                          <span className="tabular text-right">{formatNumber(u.count)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** One series, one colour; the value sits in its own column, the tooltip repeats it. */
function Bar({ value, max, label, subtle }: { value: number; max: number; label: string; subtle?: boolean }) {
  return (
    <Tooltip content={label}>
      <span className="flex h-6 items-center" role="img" aria-label={label}>
        <span
          className={cn("h-2.5 rounded-r-[4px]", subtle ? "bg-primary/55" : "bg-primary")}
          style={{ width: `${Math.max(value ? 1.5 : 0, (value / max) * 100)}%` }}
        />
      </span>
    </Tooltip>
  );
}

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Check, ChevronsUpDown, Download, PanelLeftClose, PanelLeftOpen, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { keys, staleTimes } from "@/api/keys";
import { allPages, usePositions, useEveryDemand, useReportList, useSearchAll } from "@/api/queries";
import { SELECTION_STATUSES, type ApplicantSearchItem } from "@/api/types";
import { useRole } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { inputClass } from "@/components/ui/input";
import { MultiCombobox } from "@/components/shared/Combobox";
import { DataTable } from "@/components/shared/DataTable";
import { DateField } from "@/components/shared/DateField";
import { SavedViews } from "@/components/shared/FilterBar";
import { InfiniteListFooter } from "@/components/shared/InfiniteListFooter";
import { PageHeader } from "@/components/shared/PageHeader";
import { AgencySelect, CompanySelect, EnumSelect, NationalitySelect } from "@/components/shared/Selects";
import { ApplicantQuickView } from "@/features/applicants/ApplicantQuickView";
import { downloadFile, nationalityLabel, toCsv, usePositionLabel } from "@/features/applicants/model";
import { useUrlState } from "@/hooks/useUrlState";
import { display, formatDate, formatNumber } from "@/lib/format";
import { SELECTION_META, STAGES, STATUS_LABELS, type StageId } from "@/lib/status";
import { cn } from "@/lib/utils";
import {
  PRESETS,
  REPORT_COLUMNS,
  REPORT_KEYS,
  demandPositionIds,
  effectiveStatuses,
  hiddenFor,
  isStageId,
  lookupBody,
  presetOf,
  reportBody,
  type PresetId,
  type ReportFilters,
  type ReportRow,
} from "./model";

const LOOKUP_CAP = 3000;
const PANEL_KEY = "bluekup.reports.panel";

/**
 * Reports (spec 6.11). Rows come from POST /applicants/report (cursor, Load more). The report has no
 * applicant email or nationality, so those come from POST /applicants/searches, joined by applicant.
 */
export default function ReportsPage() {
  const url = useUrlState();
  const role = useRole();
  const qc = useQueryClient();
  const positionLabel = usePositionLabel();
  const demands = useEveryDemand();
  const preset = presetOf(url.get("preset"));
  const [panelOpen, setPanelOpen] = useState(() => localStorage.getItem(PANEL_KEY) !== "closed");
  const [quick, setQuick] = useState<string | null>(null);

  const filters: ReportFilters = {
    companyId: url.get("company"),
    demandIds: url.getAll("demand"),
    positionIds: url.getAll("position"),
    stages: url.getAll("stage").filter(isStageId),
    statuses: url.getAll("status").filter((s) => s in STATUS_LABELS),
    selection: (SELECTION_STATUSES as readonly string[]).includes(url.get("selection") ?? "") ? url.get("selection") : undefined,
    agencyId: role === "agency" ? undefined : url.get("agency"),
    from: url.get("from"),
    to: url.get("to"),
    nationality: url.get("nationality"),
  };

  const dpIds = demandPositionIds(filters, demands.data);
  const waitingForDemands = filters.positionIds.length > 0 && !demands.data;
  const nothingMatches = dpIds === null && !waitingForDemands;
  const body = reportBody(filters, dpIds ?? []);
  const report = useReportList({ ...body, limit: 50 }, { enabled: !waitingForDemands && !nothingMatches });
  const lookup = useSearchAll(lookupBody(filters), { cap: LOOKUP_CAP });

  const byApplicant = useMemo(() => new Map((lookup.data ?? []).map((s) => [s.applicant_id, s])), [lookup.data]);
  const rows = useMemo<ReportRow[]>(() => {
    const joined = report.items.map((r) => {
      const s = byApplicant.get(r.applicant_id);
      return { ...r, email: s?.email ?? null, nationality: s?.nationality ?? null };
    });
    // The report cannot filter by nationality: keep rows whose applicant the nationality search returned.
    return filters.nationality && lookup.data ? joined.filter((r) => byApplicant.has(r.applicant_id)) : joined;
  }, [report.items, byApplicant, filters.nationality, lookup.data]);

  const columns = useMemo<ColumnDef<ReportRow, unknown>[]>(
    () =>
      REPORT_COLUMNS.map((c) => ({
        id: c.id,
        header: c.label,
        accessorFn: c.get,
        enableSorting: false,
        meta: { label: c.label, pinned: c.id === "name", numeric: c.kind === "number" },
        cell: ({ row }) => {
          const v = c.get(row.original);
          if (c.id === "name") return <span className="font-medium whitespace-nowrap">{display(v)}</span>;
          if (c.id === "demand_name" || c.id === "agency_name") return <span className="block max-w-56 truncate" title={v ? String(v) : undefined}>{display(v)}</span>;
          if (c.kind === "date") return <span className="tabular whitespace-nowrap">{formatDate(v as string)}</span>;
          if (c.kind === "position") return positionLabel(v as string);
          if (c.kind === "nationality") return lookup.isLoading ? <span className="text-muted-foreground">…</span> : <span className="whitespace-nowrap">{nationalityLabel(v as string)}</span>;
          if (c.id === "email" && lookup.isLoading) return <span className="text-muted-foreground">…</span>;
          return <span className={cn(c.id === "phone" || c.id === "pp_number" ? "tabular whitespace-nowrap" : undefined)}>{display(v)}</span>;
        },
      })),
    [positionLabel, lookup.isLoading],
  );

  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    if (nothingMatches) return;
    setExporting(true);
    const id = toast.loading("Exporting: 0 rows");
    try {
      let fetched = 0;
      const all = await allPages(async (cursor) => {
        const page = await ep.applicants.report({ ...body, limit: 100, cursor });
        fetched += page.items.length;
        toast.loading(`Exporting: ${formatNumber(fetched)} rows`, { id });
        return page;
      }, 50_000);
      const people: ApplicantSearchItem[] = await qc.fetchQuery({
        queryKey: keys.searchAll(role === "agency" ? { ...lookupBody(filters), agency_id: undefined } : lookupBody(filters)),
        queryFn: () => allPages((cursor) => ep.applicants.search({ ...lookupBody(filters), limit: 100, cursor }), LOOKUP_CAP),
        staleTime: staleTimes.search,
      });
      const map = new Map(people.map((s) => [s.applicant_id, s]));
      const data = all
        .filter((r) => !filters.nationality || map.has(r.applicant_id))
        .map((r) => ({ ...r, email: map.get(r.applicant_id)?.email ?? null, nationality: map.get(r.applicant_id)?.nationality ?? null }));
      const visible = REPORT_COLUMNS.filter((c) => isColumnVisible(preset, c.id));
      const csv = toCsv(
        data.map((r) =>
          Object.fromEntries(
            visible.map((c) => {
              const v = c.get(r);
              const out = c.kind === "date" ? formatDate(v as string, "") : c.kind === "position" ? positionLabel(v as string).replace("—", "") : c.kind === "nationality" ? (v ? nationalityLabel(v as string) : "") : (v ?? "");
              return [c.id, out];
            }),
          ),
        ),
        visible.map((c) => ({ key: c.id, label: c.label })),
      );
      downloadFile(csv, `${PRESETS[preset].label.toLowerCase().replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success(`Exported ${formatNumber(data.length)} rows`, { id });
    } catch {
      toast.error("Export failed. Nothing was downloaded. Try again.", { id });
    } finally {
      setExporting(false);
    }
  };

  const togglePanel = () => {
    localStorage.setItem(PANEL_KEY, panelOpen ? "closed" : "open");
    setPanelOpen(!panelOpen);
  };

  const activeCount = REPORT_KEYS.filter((k) => k !== "preset" && url.getAll(k).length > 0).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        description="Filter demand applications and export lists."
        actions={
          <>
            <SavedViews id="reports" keys={[...REPORT_KEYS]} />
            <Button variant="primary" onClick={exportCsv} loading={exporting} disabled={nothingMatches || report.isLoading}>
              <Download /> Export CSV
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {panelOpen ? (
          <aside aria-label="Report filters" className="w-full shrink-0 lg:sticky lg:top-4 lg:w-72">
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Filters</h2>
                <div className="flex items-center gap-1">
                  {activeCount > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => url.clear(REPORT_KEYS.filter((k) => k !== "preset"))}>
                      Clear
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-sm" aria-label="Hide filters" onClick={togglePanel}>
                    <PanelLeftClose />
                  </Button>
                </div>
              </div>
              <FilterPanel filters={filters} />
            </Card>
          </aside>
        ) : null}

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {!panelOpen && (
              <Button onClick={togglePanel}>
                <PanelLeftOpen /> Filters{activeCount ? ` (${activeCount})` : ""}
              </Button>
            )}
            <div role="tablist" aria-label="Preset" className="flex flex-wrap gap-1.5">
              {(Object.keys(PRESETS) as PresetId[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={p === preset}
                  title={PRESETS[p].description}
                  onClick={() => url.set({ preset: p === "candidates" ? null : p })}
                  className={cn(
                    "h-8 rounded-full border px-3 text-[13px] transition-colors",
                    p === preset ? "border-primary bg-primary-soft font-medium text-primary-soft-foreground" : "bg-card text-muted-foreground hover:bg-accent",
                  )}
                >
                  {PRESETS[p].label}
                </button>
              ))}
            </div>
          </div>

          <ResultNote filters={filters} lookupCapped={(lookup.data?.length ?? 0) >= LOOKUP_CAP} />

          {nothingMatches ? (
            <Card className="px-5 py-14 text-center">
              <p className="font-medium">No demand has these positions</p>
              <p className="mt-1 text-sm text-muted-foreground">None of the demands in this filter has a slot for the chosen positions.</p>
            </Card>
          ) : (
            <DataTable
              key={preset}
              id={`reports.${preset}`}
              columns={columns}
              data={rows}
              getRowId={(r) => `${r.applicant_id}:${r.demand_name ?? ""}:${r.position ?? ""}`}
              isLoading={report.isLoading || waitingForDemands}
              isRefreshing={report.isPlaceholderData}
              error={report.error}
              onRetry={() => report.refetch()}
              onRowClick={(r) => setQuick(r.applicant_id)}
              defaultHidden={hiddenFor(preset)}
              empty={
                <div className="py-6 text-center">
                  <SlidersHorizontal className="mx-auto mb-2 size-5 text-muted-foreground" />
                  <p className="font-medium">No applications match</p>
                  <p className="text-sm text-muted-foreground">Change or clear the filters.</p>
                </div>
              }
              footer={
                <InfiniteListFooter
                  count={rows.length}
                  noun="applications"
                  hasNextPage={report.hasNextPage}
                  isFetchingNextPage={report.isFetchingNextPage}
                  fetchNextPage={report.fetchNextPage}
                />
              }
            />
          )}
        </div>
      </div>
      <ApplicantQuickView applicantId={quick} onClose={() => setQuick(null)} />
    </div>
  );
}

/** The chooser state DataTable keeps per table id (reports.<preset>), read for the CSV export. */
function isColumnVisible(preset: PresetId, id: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(`bluekup.table.reports.${preset}.columns`) ?? "null") as Record<string, boolean> | null;
    if (saved && id in saved) return saved[id];
  } catch {
    /* ignore */
  }
  return !hiddenFor(preset).includes(id);
}

function ResultNote({ filters, lookupCapped }: { filters: ReportFilters; lookupCapped: boolean }) {
  const notes: string[] = ["Each row is one application (an applicant on a demand)."];
  if (filters.nationality) notes.push("Nationality is matched with the applicant search, so a page can hold fewer rows.");
  if (lookupCapped) notes.push(`Email and nationality are looked up for the first ${formatNumber(LOOKUP_CAP)} applicants only.`);
  return <p className="text-xs text-muted-foreground">{notes.join(" ")}</p>;
}

/* ---------- Filter panel ---------- */

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function FilterPanel({ filters }: { filters: ReportFilters }) {
  const url = useUrlState();
  const role = useRole();
  const demands = useEveryDemand();
  const positions = usePositions();

  const demandOptions = useMemo(
    () =>
      (demands.data ?? [])
        .filter((d) => !filters.companyId || d.company_id === filters.companyId)
        .map((d) => ({ value: d.demand_id, label: d.title || "Untitled demand", hint: d.status === "ACTIVE" ? undefined : d.status?.toLowerCase() })),
    [demands.data, filters.companyId],
  );
  const positionOptions = useMemo(() => (positions.data?.positions ?? []).map((p) => ({ value: p.id, label: p.label })), [positions.data]);

  return (
    <div className="space-y-4">
      <Field label="Company">
        <CompanySelect
          value={filters.companyId ?? null}
          onChange={(v) => {
            const keep = filters.demandIds.filter((id) => !v || demands.data?.find((d) => d.demand_id === id)?.company_id === v);
            url.set({ company: v, demand: keep });
          }}
          placeholder="All companies"
          clearable
        />
      </Field>
      <Field label="Demand">
        <MultiCombobox
          value={filters.demandIds}
          onChange={(v) => url.set({ demand: v })}
          options={demandOptions}
          loading={demands.isLoading}
          placeholder="All demands"
          searchPlaceholder="Search demands"
        />
      </Field>
      <Field label="Position">
        <MultiCombobox
          value={filters.positionIds}
          onChange={(v) => url.set({ position: v })}
          options={positionOptions}
          loading={positions.isLoading}
          placeholder="All positions"
          searchPlaceholder="Search positions"
        />
      </Field>
      <Field label="Stage or status">
        <StageStatusPicker stages={filters.stages} statuses={filters.statuses} />
      </Field>
      <Field label="Selection">
        <EnumSelect
          value={filters.selection ?? null}
          onChange={(v) => url.set({ selection: v })}
          options={SELECTION_STATUSES.map((s) => ({ value: s, label: SELECTION_META[s].label }))}
          placeholder="Any selection"
          clearable
        />
      </Field>
      {role !== "agency" && (
        <Field label="Agency">
          <AgencySelect value={filters.agencyId ?? null} onChange={(v) => url.set({ agency: v })} placeholder="All agencies" clearable />
        </Field>
      )}
      <div role="group" aria-labelledby="report-range-label" className="space-y-1.5">
        <p id="report-range-label" className="text-sm font-medium">
          Date range
        </p>
        <div className="grid grid-cols-2 gap-2">
          <DateField value={filters.from ?? null} onChange={(v) => url.set({ from: v })} id="report-from" placeholder="From" aria-label="From date" />
          <DateField value={filters.to ?? null} onChange={(v) => url.set({ to: v })} id="report-to" placeholder="To" aria-label="To date" />
        </div>
      </div>
      <Field label="Nationality">
        <NationalitySelect value={filters.nationality ?? null} onChange={(v) => url.set({ nationality: v })} placeholder="Any nationality" clearable />
      </Field>
    </div>
  );
}

/** Multi select grouped by stage (spec 2.4): pick a whole stage or single statuses. */
function StageStatusPicker({ stages, statuses }: { stages: StageId[]; statuses: string[] }) {
  const url = useUrlState();
  const [open, setOpen] = useState(false);
  const picked = effectiveStatuses({ stages, statuses });
  const summary =
    picked.length === 0
      ? "Any status"
      : [...stages.map((s) => STAGES.find((x) => x.id === s)!.label), ...statuses.filter((s) => !stages.some((st) => STAGES.find((x) => x.id === st)!.statuses.includes(s as never))).map((s) => STATUS_LABELS[s as keyof typeof STATUS_LABELS])].join(", ");

  const toggleStage = (id: StageId) => {
    const stage = STAGES.find((s) => s.id === id)!;
    if (stages.includes(id)) url.set({ stage: stages.filter((s) => s !== id) });
    else url.set({ stage: [...stages, id], status: statuses.filter((s) => !stage.statuses.includes(s as never)) });
  };
  const toggleStatus = (status: string) => {
    const stage = STAGES.find((s) => s.statuses.includes(status as never))!;
    if (stages.includes(stage.id)) {
      // Unpicking one status of a whole stage: keep the rest of that stage as single statuses.
      url.set({ stage: stages.filter((s) => s !== stage.id), status: [...statuses, ...stage.statuses.filter((s) => s !== status)] });
    } else url.set({ status: statuses.includes(status) ? statuses.filter((s) => s !== status) : [...statuses, status] });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" role="combobox" aria-expanded={open} className={cn(inputClass, "items-center justify-between gap-2 text-left")}>
          <span className={cn("truncate", picked.length === 0 && "text-muted-foreground")}>{summary}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command>
          <CommandInput placeholder="Search statuses" />
          <CommandList className="max-h-80">
            {STAGES.map((stage) => (
              <CommandGroup key={stage.id} heading={stage.label}>
                <CommandItem value={`stage ${stage.label}`} onSelect={() => toggleStage(stage.id)}>
                  <Check className={cn("size-4", stages.includes(stage.id) ? "opacity-100" : "opacity-0")} />
                  <span className="font-medium">All of {stage.label}</span>
                </CommandItem>
                {stage.statuses.map((s) => (
                  <CommandItem key={s} value={`${stage.label} ${STATUS_LABELS[s]}`} onSelect={() => toggleStatus(s)} className="pl-6">
                    <Check className={cn("size-4", picked.includes(s) ? "opacity-100" : "opacity-0")} />
                    {STATUS_LABELS[s]}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

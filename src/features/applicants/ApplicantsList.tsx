import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { Briefcase, Download, ExternalLink, FileText, Keyboard, MoreHorizontal, Plus, ScanLine, Trash2 } from "lucide-react";
import * as ep from "@/api/endpoints";
import { useAgencies, useApplicantSearchList, useApplicantsList, useNationalities } from "@/api/queries";
import { APPLICANT_DEMAND_STATUSES, type ApplicantListItem, type ApplicantSearchItem } from "@/api/types";
import { useRole } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DataTable } from "@/components/shared/DataTable";
import { FilterBar, type FilterDef } from "@/components/shared/FilterBar";
import { InfiniteListFooter } from "@/components/shared/InfiniteListFooter";
import { PageHeader } from "@/components/shared/PageHeader";
import { Pill, StagePill } from "@/components/shared/Pills";
import { EmptyState, NoResults } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { display, formatDate } from "@/lib/format";
import { NATIONALITY_LABELS, STAGES, STAGE_BY_ID, STATUS_LABELS, type StageId } from "@/lib/status";
import { humanize } from "@/lib/utils";
import { usePrefs } from "@/stores/prefs";
import { AddToDemandDialog, type AddTarget } from "./AddToDemandDialog";
import { ApplicantQuickView } from "./ApplicantQuickView";
import { CvPreview, CvSubMenu } from "./CvMenu";
import { DeleteApplicantDialog } from "./DeleteApplicantDialog";
import { agencyLabel, downloadFile, nationalityLabel, toCsv, usePositionLabel } from "./model";

/** One row shape for both list endpoints. Search with demand filters returns one row per demand application. */
interface Row {
  key: string;
  applicant_id: string;
  name: string;
  pp_number?: string | null;
  nationality?: string | null;
  agency_name?: string | null;
  preferred_position?: string | null;
  demand_id?: string | null;
  demand_title?: string | null;
  status?: string | null;
  phone?: string | null;
  email?: string | null;
  created_date?: string | null;
  cancelled?: boolean;
}

const na = (v?: string | null) => (v && v !== "N/A" ? v : null);

const fromList = (a: ApplicantListItem): Row => ({
  key: a.applicant_id,
  applicant_id: a.applicant_id,
  name: a.name || "Unnamed",
  pp_number: a.pp_number,
  nationality: a.nationality,
  agency_name: a.agency_name,
  preferred_position: a.preferred_position,
  phone: a.phone,
  email: a.email,
  created_date: a.created_date,
  cancelled: a.cancelled,
});

const fromSearch = (a: ApplicantSearchItem): Row => ({
  key: `${a.applicant_id}:${na(a.demand_id) ?? ""}`,
  applicant_id: a.applicant_id,
  name: a.name || "Unnamed",
  pp_number: a.pp_number,
  nationality: a.nationality,
  agency_name: a.agency_name,
  preferred_position: na(a.position),
  demand_id: na(a.demand_id),
  demand_title: na(a.demand_title) ?? na(a.demand_name),
  status: na(a.status),
  phone: a.phone,
  email: a.email,
  cancelled: a.cancelled,
});

const URL_KEYS = ["q", "agency", "nationality", "stage", "onDemand", "cancelled"];

/** Applicants list (spec 6.3). Company users see their candidates in Phase 3 instead. */
export default function ApplicantsList() {
  const role = useRole();
  const can = useCan();
  const navigate = useNavigate();
  const url = useUrlState();
  const positionLabel = usePositionLabel();
  const { rowsPerPage, setRowsPerPage } = usePrefs();

  const search = url.get("q") ?? "";
  const agencyId = can("applicant.search") && role !== "agency" ? url.get("agency") : undefined;
  const nationality = url.get("nationality");
  const stages = url.getAll("stage") as StageId[];
  const onDemand = url.getBool("onDemand");
  const onlyCancelled = url.getBool("cancelled");

  // Nationality, stage and "on a demand" need POST /applicants/searches; plain lists use GET /applicants.
  const searchMode = Boolean(nationality || stages.length || onDemand);
  const statuses = stages.length ? stages.flatMap((s) => STAGE_BY_ID[s]?.statuses ?? []) : onDemand ? [...APPLICANT_DEMAND_STATUSES] : undefined;

  const listQ = useApplicantsList({ search: search || undefined, agency_id: agencyId, limit: rowsPerPage });
  const searchQ = useApplicantSearchList(
    { search: search || undefined, agency_id: agencyId, nationality: nationality || undefined, status: statuses, limit: rowsPerPage },
    { enabled: searchMode },
  );
  const q = searchMode ? searchQ : listQ;

  const rows = useMemo(() => {
    const all = searchMode ? searchQ.items.map(fromSearch) : listQ.items.map(fromList);
    // The API has no cancelled filter; applied to loaded rows.
    return onlyCancelled ? all.filter((r) => r.cancelled) : all;
  }, [searchMode, searchQ.items, listQ.items, onlyCancelled]);

  const viewId = url.get("view") ?? null;
  const [addTargets, setAddTargets] = useState<AddTarget[] | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<Row[] | null>(null);
  const [cv, setCv] = useState<{ row: Row; cvId: string; cvName: string } | null>(null);
  const clearSelection = useRef<(() => void) | null>(null);

  const agencies = useAgencies({ enabled: can("applicant.search") && role !== "agency" });
  const nationalities = useNationalities();

  const filters: FilterDef[] = [
    ...(role === "admin" || role === "super_agency"
      ? [
          {
            key: "agency",
            label: "Agency",
            loading: agencies.isLoading,
            options: (agencies.data ?? []).map((a) => ({ value: a.agency_id, label: a.name || "Unnamed agency" })),
          },
        ]
      : []),
    {
      key: "nationality",
      label: "Nationality",
      loading: nationalities.isLoading,
      options: (nationalities.data ?? Object.keys(NATIONALITY_LABELS)).map((n) => ({
        value: n,
        label: NATIONALITY_LABELS[n]?.label ?? humanize(n),
        icon: <span>{NATIONALITY_LABELS[n]?.flag}</span>,
      })),
    },
    { key: "stage", label: "Stage", multi: true, options: STAGES.map((s) => ({ value: s.id, label: s.label })) },
    { type: "toggle", key: "onDemand", label: "On a demand" },
    { type: "toggle", key: "cancelled", label: "Cancelled only" },
  ];

  const columns = useMemo<ColumnDef<Row, unknown>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        header: "Name",
        meta: { pinned: true },
        cell: ({ row: { original: r } }) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={r.name} className="size-7" />
            <span className="truncate font-medium">{r.name}</span>
            {r.cancelled && <Pill tone="red" dot={false}>Cancelled</Pill>}
          </div>
        ),
      },
      { id: "passport", accessorKey: "pp_number", header: "Passport no", cell: (c) => <span className="tabular">{display(c.getValue() as string)}</span> },
      { id: "nationality", accessorKey: "nationality", header: "Nationality", cell: (c) => <span className="whitespace-nowrap">{nationalityLabel(c.getValue() as string)}</span> },
      { id: "agency", accessorFn: (r) => agencyLabel(r.agency_name), header: "Agency", cell: (c) => <span className="whitespace-nowrap">{c.getValue() as string}</span> },
      { id: "position", accessorFn: (r) => positionLabel(r.preferred_position), header: "Preferred position" },
      {
        id: "demand",
        accessorFn: (r) => r.demand_title ?? "",
        header: "Current demand",
        meta: { label: "Current demand and stage" },
        cell: ({ row: { original: r } }) =>
          r.demand_title || r.status ? (
            <div className="flex min-w-0 flex-col gap-1">
              {r.demand_title && <span className="truncate text-[13px]">{r.demand_title}</span>}
              <span title={r.status ? STATUS_LABELS[r.status as keyof typeof STATUS_LABELS] : undefined}>
                <StagePill status={r.status} />
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      { id: "phone", accessorKey: "phone", header: "Phone", cell: (c) => <span className="tabular whitespace-nowrap">{display(c.getValue() as string)}</span> },
      {
        id: "created",
        accessorKey: "created_date",
        header: "Created",
        cell: (c) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(c.getValue() as string)}</span>,
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        enableHiding: false,
        size: 48,
        cell: ({ row: { original: r } }) => (
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.name}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-52">
                <DropdownMenuItem onSelect={() => navigate(`/applicants/${r.applicant_id}`)}>
                  <ExternalLink /> Open
                </DropdownMenuItem>
                {can("application.add") && !r.cancelled && (
                  <DropdownMenuItem onSelect={() => setAddTargets([{ applicant_id: r.applicant_id, name: r.name }])}>
                    <Briefcase /> Add to demand
                  </DropdownMenuItem>
                )}
                {can("applicant.cv.build") && <CvSubMenu onPick={(p) => setCv({ row: r, ...p })} />}
                {can("applicant.delete") && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem destructive onSelect={() => setDeleteTargets([r])}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [can, navigate, positionLabel],
  );

  const exportAll = async () => {
    const id = toast.loading("Preparing export…");
    try {
      const all: Row[] = [];
      let cursor: string | null = null;
      do {
        const page: { items: Row[]; next: string | null } = searchMode
          ? await ep.applicants
              .search({ search: search || undefined, agency_id: agencyId, nationality: nationality || undefined, status: statuses, limit: 100, cursor })
              .then((r) => ({ items: r.items.map(fromSearch), next: r.pagination.has_more ? r.pagination.next_cursor : null }))
          : await ep.applicants
              .list({ search: search || undefined, agency_id: role === "agency" ? undefined : agencyId, limit: 100, cursor })
              .then((r) => ({ items: r.items.map(fromList), next: r.pagination.has_more ? r.pagination.next_cursor : null }));
        all.push(...page.items);
        cursor = page.next;
        toast.loading(`Exporting… ${all.length} rows`, { id });
      } while (cursor);
      exportRows(onlyCancelled ? all.filter((r) => r.cancelled) : all);
      toast.success(`Exported ${all.length} rows`, { id });
    } catch {
      toast.error("Export failed. Try again.", { id });
    }
  };

  const exportRows = (list: Row[]) =>
    downloadFile(
      toCsv(
        list.map((r) => ({
          ...r,
          agency: agencyLabel(r.agency_name),
          nationality: nationalityLabel(r.nationality).replace(/^\S+\s/, ""),
          position: positionLabel(r.preferred_position),
          stage: r.status ? (STATUS_LABELS[r.status as keyof typeof STATUS_LABELS] ?? r.status) : "",
          created: formatDate(r.created_date, ""),
        })),
        [
          { key: "name", label: "Name" },
          { key: "pp_number", label: "Passport no" },
          { key: "nationality", label: "Nationality" },
          { key: "agency", label: "Agency" },
          { key: "position", label: "Preferred position" },
          { key: "demand_title", label: "Demand" },
          { key: "stage", label: "Status" },
          { key: "phone", label: "Phone" },
          { key: "email", label: "Email" },
          { key: "created", label: "Created" },
        ],
      ),
      `applicants-${new Date().toISOString().slice(0, 10)}.csv`,
    );

  const hasFilters = URL_KEYS.some((k) => url.getAll(k).length > 0);
  const countLabel = q.isLoading ? null : `${rows.length}${q.hasNextPage ? "+" : ""}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Applicants"
        meta={countLabel && <span className="tabular rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{countLabel}</span>}
        description={role === "agency" ? "Applicants registered by your agency." : "Every applicant across your agencies."}
        actions={
          <>
            {can("applicant.search") && (
              <Button onClick={exportAll} disabled={q.isLoading || rows.length === 0}>
                <Download /> Export CSV
              </Button>
            )}
            {can("applicant.create") && (
              <Button variant="primary" asChild>
                <Link to="/applicants/new">
                  <Plus /> New applicant
                </Link>
              </Button>
            )}
          </>
        }
      />

      <FilterBar searchPlaceholder="Search name or passport no" filters={filters} savedViewsId="applicants" resetKeys={["sort"]} />

      <DataTable
        id="applicants"
        columns={columns}
        data={rows}
        getRowId={(r) => r.key}
        isLoading={q.isLoading}
        isRefreshing={q.isPlaceholderData}
        error={q.error}
        onRetry={() => q.refetch()}
        onRowClick={(r) => url.set({ view: r.applicant_id })}
        defaultHidden={role === "agency" ? ["agency"] : []}
        selectable={can("application.add") || can("applicant.delete") || can("applicant.search")}
        bulkActions={(selected, clear) => {
          clearSelection.current = clear;
          const unique = Array.from(new Map(selected.map((r) => [r.applicant_id, r])).values());
          return (
            <>
              {can("application.add") && (
                <Button size="sm" onClick={() => setAddTargets(unique.filter((r) => !r.cancelled).map((r) => ({ applicant_id: r.applicant_id, name: r.name })))}>
                  <Briefcase /> Add to demand
                </Button>
              )}
              <Button size="sm" onClick={() => exportRows(selected)}>
                <Download /> Export CSV
              </Button>
              {can("applicant.delete") && (
                <Button size="sm" variant="destructive-ghost" onClick={() => setDeleteTargets(unique)}>
                  <Trash2 /> Delete
                </Button>
              )}
            </>
          );
        }}
        empty={
          hasFilters ? (
            <NoResults onClear={() => url.clear(URL_KEYS)} />
          ) : (
            <EmptyState title="No applicants yet" description="Scan a passport to register the first one in seconds." icon={<FileText />}>
              {can("applicant.create") && (
                <>
                  <Button variant="primary" asChild>
                    <Link to="/applicants/new?mode=scan">
                      <ScanLine /> Scan passport
                    </Link>
                  </Button>
                  <Button asChild>
                    <Link to="/applicants/new?mode=manual">
                      <Keyboard /> Enter manually
                    </Link>
                  </Button>
                </>
              )}
            </EmptyState>
          )
        }
        footer={
          <InfiniteListFooter
            count={rows.length}
            noun={searchMode && statuses ? "applications" : "applicants"}
            hasNextPage={q.hasNextPage}
            isFetchingNextPage={q.isFetchingNextPage}
            fetchNextPage={q.fetchNextPage}
            pageSize={rowsPerPage}
            onPageSizeChange={setRowsPerPage}
          />
        }
      />

      <ApplicantQuickView applicantId={viewId} onClose={() => url.set({ view: null })} />

      {addTargets && (
        <AddToDemandDialog
          open
          onOpenChange={(o) => !o && setAddTargets(null)}
          targets={addTargets}
          onDone={() => clearSelection.current?.()}
        />
      )}
      {deleteTargets && (
        <DeleteApplicantDialog
          open
          onOpenChange={(o) => !o && setDeleteTargets(null)}
          targets={deleteTargets}
          onDeleted={() => {
            setDeleteTargets(null);
            clearSelection.current?.();
          }}
        />
      )}
      {cv && <CvPreview applicantId={cv.row.applicant_id} applicantName={cv.row.name} picked={cv} onClose={() => setCv(null)} />}
    </div>
  );
}

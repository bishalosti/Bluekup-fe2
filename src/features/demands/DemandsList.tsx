import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useQueries } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Ban, Briefcase, ExternalLink, LayoutGrid, MoreHorizontal, Pencil, Plus, Rows3, Trash2 } from "lucide-react";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useAgencies, useCompanies, useDemandsList, usePositions } from "@/api/queries";
import { DEMAND_STATUSES, type Demand, type DemandDetail } from "@/api/types";
import { useRole } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FilterBar, type FilterDef } from "@/components/shared/FilterBar";
import { InfiniteListFooter } from "@/components/shared/InfiniteListFooter";
import { PageHeader } from "@/components/shared/PageHeader";
import { DemandStatusPill } from "@/components/shared/Pills";
import { EmptyState, ErrorState, NoResults } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { countries } from "@/lib/countries";
import { formatDate } from "@/lib/format";
import { DEMAND_STATUS_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { usePrefs } from "@/stores/prefs";
import { CountryCell, ExpiryCell, PositionChips, SeatsBar } from "./cells";
import { filledSeats, salaryRange, totalSeats } from "./model";
import { useDeleteDemand, useSetDemandStatus } from "./mutations";

const URL_KEYS = ["q", "company", "country", "position", "status", "agency"];

/** Demands list (spec 6.6). */
export default function DemandsList() {
  const role = useRole();
  const can = useCan();
  const url = useUrlState();
  const navigate = useNavigate();
  const { rowsPerPage, setRowsPerPage } = usePrefs();
  const isCompany = role === "company";
  const layout = url.get("layout") === "cards" ? "cards" : "table";

  const filters = {
    search: url.get("q") || undefined,
    company_id: isCompany ? undefined : url.get("company") || undefined,
    country: url.get("country") || undefined,
    position_id: url.getAll("position").length ? url.getAll("position") : undefined,
    status: url.getAll("status").length ? url.getAll("status") : undefined,
    agency_id: role === "admin" || role === "super_agency" ? url.get("agency") || undefined : undefined,
    limit: rowsPerPage,
  };
  const q = useDemandsList(filters);

  const companies = useCompanies();
  const agencies = useAgencies({ enabled: role === "admin" || role === "super_agency" });
  const positions = usePositions();
  const companyName = (id?: string | null) => companies.data?.find((c) => c.company_id === id)?.name ?? (id ? (companies.isLoading ? "…" : "—") : "—");

  // Seats filled needs the demand detail (the list has no counts). Read it from the cache only: no extra calls.
  const details = useQueries({
    queries: q.items.map((d) => ({ queryKey: keys.demand(d.demand_id), queryFn: () => ep.demands.get(d.demand_id), enabled: false })),
  });
  const filledOf = (id: string) => {
    const detail = details.find((r) => (r.data as DemandDetail | undefined)?.demand_id === id)?.data as DemandDetail | undefined;
    return detail ? filledSeats(detail.applicants) : null;
  };

  const [cancelling, setCancelling] = useState<Demand | null>(null);
  const [deleting, setDeleting] = useState<Demand | null>(null);
  const setStatus = useSetDemandStatus();
  const del = useDeleteDemand();

  const filterDefs: FilterDef[] = [
    ...(!isCompany
      ? [{ key: "company", label: "Company", loading: companies.isLoading, options: (companies.data ?? []).map((c) => ({ value: c.company_id, label: c.name || "Unnamed company" })) }]
      : []),
    {
      key: "country",
      label: "Country",
      options: countries().map((c) => ({ value: c.name, label: c.name, icon: <span>{c.flag}</span> })),
    },
    {
      key: "position",
      label: "Position",
      multi: true,
      loading: positions.isLoading,
      options: (positions.data?.positions ?? []).map((p) => ({ value: p.id, label: p.label })),
    },
    { key: "status", label: "Status", multi: true, options: DEMAND_STATUSES.map((s) => ({ value: s, label: DEMAND_STATUS_META[s].label })) },
    ...(role === "admin" || role === "super_agency"
      ? [{ key: "agency", label: "Agency", loading: agencies.isLoading, options: (agencies.data ?? []).map((a) => ({ value: a.agency_id, label: a.name || "Unnamed agency" })) }]
      : []),
  ];

  const actions = (d: Demand) => (
    <DropdownMenuContent className="w-48">
      <DropdownMenuItem onSelect={() => navigate(`/demands/${d.demand_id}`)}>
        <ExternalLink /> View
      </DropdownMenuItem>
      {can("demand.edit") && (
        <DropdownMenuItem onSelect={() => navigate(`/demands/${d.demand_id}/edit`)}>
          <Pencil /> Edit
        </DropdownMenuItem>
      )}
      {(can("demand.cancel") && d.status === "ACTIVE") || can("demand.delete") ? <DropdownMenuSeparator /> : null}
      {can("demand.cancel") && d.status === "ACTIVE" && (
        <DropdownMenuItem destructive onSelect={() => setCancelling(d)}>
          <Ban /> Cancel demand
        </DropdownMenuItem>
      )}
      {can("demand.delete") && (
        <DropdownMenuItem destructive onSelect={() => setDeleting(d)}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      )}
    </DropdownMenuContent>
  );

  const columns = useMemo<ColumnDef<Demand, unknown>[]>(
    () => [
      {
        id: "title",
        accessorKey: "title",
        header: "Title",
        meta: { pinned: true },
        cell: ({ row: { original: d } }) => <span className="block min-w-48 font-medium">{d.title || "Untitled demand"}</span>,
      },
      ...(isCompany ? [] : [{ id: "company", accessorFn: (d: Demand) => companyName(d.company_id), header: "Company" } as ColumnDef<Demand, unknown>]),
      { id: "country", accessorKey: "country", header: "Country", cell: ({ row: { original: d } }) => <CountryCell value={d.country} /> },
      { id: "positions", header: "Positions", enableSorting: false, cell: ({ row: { original: d } }) => <PositionChips demand={d} inline /> },
      { id: "salary", header: "Salary", enableSorting: false, cell: ({ row: { original: d } }) => <span className="whitespace-nowrap">{salaryRange(d.positions) ?? "—"}</span> },
      { id: "seats", header: "Seats filled", enableSorting: false, cell: ({ row: { original: d } }) => <SeatsBar filled={filledOf(d.demand_id)} total={totalSeats(d)} /> },
      { id: "received", accessorKey: "received_date", header: "Received", cell: (c) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(c.getValue() as string)}</span> },
      { id: "expires", accessorKey: "expired_date", header: "Expires", cell: ({ row: { original: d } }) => <ExpiryCell demand={d} /> },
      { id: "status", accessorKey: "status", header: "Status", cell: (c) => <DemandStatusPill status={c.getValue() as string} /> },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        enableHiding: false,
        size: 48,
        cell: ({ row: { original: d } }) => (
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${d.title || "demand"}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              {actions(d)}
            </DropdownMenu>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isCompany, companies.data, details, can],
  );

  const hasFilters = URL_KEYS.some((k) => url.getAll(k).length > 0);
  const countLabel = q.isLoading ? null : `${q.items.length}${q.hasNextPage ? "+" : ""}`;
  const empty = hasFilters ? (
    <NoResults onClear={() => url.clear(URL_KEYS)} />
  ) : (
    <EmptyState icon={<Briefcase />} title="No demands yet" description={can("demand.create") ? "Create a demand when an employer sends a requirement." : "Demands assigned to you appear here."}>
      {can("demand.create") && (
        <Button variant="primary" asChild>
          <Link to="/demands/new">
            <Plus /> New demand
          </Link>
        </Button>
      )}
    </EmptyState>
  );
  const footer = (
    <InfiniteListFooter
      count={q.items.length}
      noun="demands"
      hasNextPage={q.hasNextPage}
      isFetchingNextPage={q.isFetchingNextPage}
      fetchNextPage={q.fetchNextPage}
      pageSize={rowsPerPage}
      onPageSizeChange={setRowsPerPage}
    />
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={isCompany ? "My demands" : "Demands"}
        meta={countLabel && <span className="tabular rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{countLabel}</span>}
        description={isCompany ? "Your requirements and how many seats are filled." : role === "agency" ? "Demands assigned to your agency." : "Employer requirements and their seats."}
        actions={
          can("demand.create") && (
            <Button variant="primary" asChild>
              <Link to="/demands/new">
                <Plus /> New demand
              </Link>
            </Button>
          )
        }
      />

      <FilterBar searchPlaceholder="Search demand title" filters={filterDefs} savedViewsId="demands" resetKeys={["sort"]}>
        <div className="ml-auto flex rounded-[var(--radius-control)] border bg-card p-0.5" role="group" aria-label="Layout">
          {(
            [
              ["table", Rows3, "Table"],
              ["cards", LayoutGrid, "Cards"],
            ] as const
          ).map(([v, Icon, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={layout === v}
              aria-label={`${label} view`}
              onClick={() => url.set({ layout: v === "table" ? null : v })}
              className={cn("flex h-7 items-center gap-1.5 rounded-[6px] px-2 text-xs transition-colors", layout === v ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              <Icon className="size-3.5" /> {label}
            </button>
          ))}
        </div>
      </FilterBar>

      {layout === "table" ? (
        <DataTable
          id="demands"
          columns={columns}
          data={q.items}
          getRowId={(d) => d.demand_id}
          isLoading={q.isLoading}
          isRefreshing={q.isPlaceholderData}
          error={q.error}
          onRetry={() => q.refetch()}
          onRowClick={(d) => navigate(`/demands/${d.demand_id}`)}
          empty={empty}
          footer={footer}
        />
      ) : q.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-[var(--radius-card)]" />
          ))}
        </div>
      ) : q.error ? (
        <Card>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </Card>
      ) : q.items.length === 0 ? (
        <Card>{empty}</Card>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {q.items.map((d) => (
              <DemandCard
                key={d.demand_id}
                demand={d}
                company={isCompany ? null : companyName(d.company_id)}
                filled={filledOf(d.demand_id)}
                menu={
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${d.title || "demand"}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    {actions(d)}
                  </DropdownMenu>
                }
              />
            ))}
          </div>
          <Card>{footer}</Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelling)}
        onOpenChange={(o) => !o && setCancelling(null)}
        title="Cancel this demand?"
        description={`${cancelling?.title || "This demand"} will be marked Cancelled. Applicants stay on it. You can undo right after.`}
        confirmLabel="Cancel demand"
        onConfirm={() =>
          cancelling && setStatus.mutateAsync({ demandId: cancelling.demand_id, status: "CANCELLED", previous: cancelling.status }).then(() => setCancelling(null))
        }
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this demand?"
        description={`${deleting?.title || "This demand"} and its positions will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete demand"
        confirmText={deleting?.title || undefined}
        onConfirm={() => deleting && del.mutateAsync({ demandId: deleting.demand_id, title: deleting.title }).then(() => setDeleting(null))}
      />
    </div>
  );
}

/* ---------- Cells ---------- */

function DemandCard({ demand: d, company, filled, menu }: { demand: Demand; company: string | null; filled: number | null; menu: React.ReactNode }) {
  return (
    <Card className="group relative flex flex-col gap-3 p-4 transition-shadow duration-150 hover:shadow-soft">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link to={`/demands/${d.demand_id}`} className="line-clamp-2 font-semibold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {d.title || "Untitled demand"}
          </Link>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-muted-foreground">
            {company && <span className="truncate">{company}</span>}
            {company && d.country && <span>·</span>}
            <CountryCell value={d.country} />
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-1">
          <DemandStatusPill status={d.status} />
          {menu}
        </div>
      </div>
      <PositionChips demand={d} max={4} />
      <SeatsBar filled={filled} total={totalSeats(d)} />
      <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
        <span>{salaryRange(d.positions) ?? "No salary set"}</span>
        <span className="flex items-center gap-1">
          Expires <ExpiryCell demand={d} />
        </span>
      </div>
    </Card>
  );
}

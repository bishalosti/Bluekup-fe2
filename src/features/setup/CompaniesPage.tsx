import { useMemo, useState } from "react";
import { Link } from "react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, Plus } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useCompanies, useEveryDemand } from "@/api/queries";
import type { Company } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState, NoResults } from "@/components/shared/States";
import { CountryCell } from "@/features/demands/cells";
import { useUrlState } from "@/hooks/useUrlState";
import { display, formatNumber } from "@/lib/format";
import { OrgFormDrawer } from "./OrgForm";
import { ContactCell, RowMenu, matchesSearch, plural } from "./orgs";

type CompanyRow = Company & { industry?: string | null };

/** Companies (spec 6.13). Admin manages; Super Agency and Agency view only. */
export default function CompaniesPage() {
  const can = useCan();
  const manage = can("company.manage");
  const url = useUrlState();
  const q = url.get("q");
  const companies = useCompanies();
  const demands = useEveryDemand();
  const [editing, setEditing] = useState<CompanyRow | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<CompanyRow | null>(null);
  const qc = useQueryClient();

  const usage = useMemo(() => {
    const map = new Map<string, { active: number; total: number }>();
    for (const d of demands.data ?? []) {
      if (!d.company_id) continue;
      const u = map.get(d.company_id) ?? { active: 0, total: 0 };
      u.total++;
      if (d.status === "ACTIVE") u.active++;
      map.set(d.company_id, u);
    }
    return map;
  }, [demands.data]);

  const rows = useMemo(
    () => ((companies.data ?? []) as CompanyRow[]).filter((c) => matchesSearch(q, c.name, c.email, c.country, c.industry)),
    [companies.data, q],
  );

  const remove = useMutation({
    mutationFn: (c: CompanyRow) => ep.companies.remove(c.company_id),
    onSuccess: (_r, c) => {
      void qc.invalidateQueries({ queryKey: keys.companies() });
      toast.success(`${c.name || "Company"} deleted`);
    },
  });

  const columns = useMemo<ColumnDef<CompanyRow, unknown>[]>(
    () => [
      { id: "name", accessorFn: (c) => c.name ?? "", header: "Name", meta: { pinned: true }, cell: ({ row: { original: c } }) => <span className="font-medium">{display(c.name)}</span> },
      { id: "country", accessorFn: (c) => c.country ?? "", header: "Country", cell: ({ row: { original: c } }) => <CountryCell value={c.country} /> },
      { id: "industry", accessorFn: (c) => c.industry ?? "", header: "Industry", cell: ({ row: { original: c } }) => display(c.industry) },
      { id: "contact", accessorFn: (c) => c.email ?? "", header: "Contact", enableSorting: false, cell: ({ row: { original: c } }) => <ContactCell email={c.email} phone={c.phone} /> },
      {
        id: "active",
        accessorFn: (c) => usage.get(c.company_id)?.active ?? 0,
        header: "Active demands",
        meta: { numeric: true },
        cell: ({ row: { original: c } }) => {
          const n = usage.get(c.company_id)?.active ?? 0;
          if (demands.isLoading) return <span className="text-muted-foreground">…</span>;
          return n ? (
            <Link to={`/demands?company=${c.company_id}&status=ACTIVE`} onClick={(e) => e.stopPropagation()} className="tabular hover:underline">
              {formatNumber(n)}
            </Link>
          ) : (
            <span className="tabular text-muted-foreground">0</span>
          );
        },
      },
      ...(manage
        ? [
            {
              id: "actions",
              header: () => <span className="sr-only">Actions</span>,
              enableSorting: false,
              enableHiding: false,
              size: 48,
              cell: ({ row: { original: c } }) => (
                <RowMenu label={c.name || "company"} onEdit={() => setEditing(c)} destructive={{ label: "Delete", onSelect: () => setDeleting(c) }} />
              ),
            } satisfies ColumnDef<CompanyRow, unknown>,
          ]
        : []),
    ],
    [usage, demands.isLoading, manage],
  );

  const used = deleting ? usage.get(deleting.company_id) : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Companies"
        description={manage ? "Employers who send demands." : "Employers who send demands. View only."}
        actions={
          manage && (
            <Button variant="primary" onClick={() => setEditing(null)}>
              <Plus /> New company
            </Button>
          )
        }
      />
      <FilterBar searchPlaceholder="Search companies" />
      <DataTable
        id="companies"
        columns={columns}
        data={rows}
        getRowId={(c) => c.company_id}
        isLoading={companies.isLoading}
        error={companies.error}
        onRetry={() => companies.refetch()}
        onRowClick={manage ? (c) => setEditing(c) : undefined}
        empty={
          q ? (
            <NoResults onClear={() => url.clear(["q"])} />
          ) : (
            <EmptyState icon={<Building2 />} title="No companies yet" description={manage ? "Add the employers you recruit for." : "Companies added by your admin appear here."}>
              {manage && (
                <Button variant="primary" onClick={() => setEditing(null)}>
                  <Plus /> New company
                </Button>
              )}
            </EmptyState>
          )
        }
        footer={<p className="border-t px-4 py-2.5 text-sm text-muted-foreground">{plural(rows.length, "company", "companies")}</p>}
      />
      {manage && <OrgFormDrawer kind="company" open={editing !== undefined} onOpenChange={(o) => !o && setEditing(undefined)} org={editing} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name || "this company"}?`}
        description={
          used?.total
            ? `${deleting?.name} has ${plural(used.total, "demand")} (${used.active} active). Those demands will lose their company. This cannot be undone.`
            : "The company is removed from your account. This cannot be undone."
        }
        confirmText={used?.total ? (deleting?.name ?? undefined) : undefined}
        onConfirm={() => deleting && remove.mutateAsync(deleting)}
      />
    </div>
  );
}

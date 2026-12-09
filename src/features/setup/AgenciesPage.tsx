import { useMemo, useState } from "react";
import { Link } from "react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { Network, Plus } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useAgencies, useApplicantsPerUser, useUsers } from "@/api/queries";
import type { Agency } from "@/api/types";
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

/** Agencies (spec 6.13). Admin manages; Super Agency views only. */
export default function AgenciesPage() {
  const can = useCan();
  const manage = can("agency.manage");
  const url = useUrlState();
  const q = url.get("q");
  const agencies = useAgencies();
  const users = useUsers();
  // Applicants per agency come from the analytics endpoint both roles may read (no extra list calls).
  const perUser = useApplicantsPerUser();
  const [editing, setEditing] = useState<Agency | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Agency | null>(null);
  const qc = useQueryClient();

  const counts = useMemo(() => {
    const map = new Map<string, { users: number; applicants: number }>();
    const get = (id: string) => map.get(id) ?? map.set(id, { users: 0, applicants: 0 }).get(id)!;
    for (const u of users.data ?? []) if (u.agency_id && u.status === "ACTIVE") get(u.agency_id).users++;
    for (const a of perUser.data?.agencies ?? []) if (a.agency_id) get(a.agency_id).applicants += a.total_count;
    return map;
  }, [users.data, perUser.data]);

  const rows = useMemo(() => (agencies.data ?? []).filter((a) => matchesSearch(q, a.name, a.email, a.country)), [agencies.data, q]);

  const remove = useMutation({
    mutationFn: (a: Agency) => ep.agencies.remove(a.agency_id),
    onSuccess: (_r, a) => {
      void qc.invalidateQueries({ queryKey: keys.agencies() });
      toast.success(`${a.name || "Agency"} deleted`);
    },
  });

  const countCell = (n: number | undefined, loading: boolean, to?: string) => {
    if (loading) return <span className="text-muted-foreground">…</span>;
    if (!n) return <span className="tabular text-muted-foreground">0</span>;
    return to ? (
      <Link to={to} onClick={(e) => e.stopPropagation()} className="tabular hover:underline">
        {formatNumber(n)}
      </Link>
    ) : (
      <span className="tabular">{formatNumber(n)}</span>
    );
  };

  const columns = useMemo<ColumnDef<Agency, unknown>[]>(
    () => [
      { id: "name", accessorFn: (a) => a.name ?? "", header: "Name", meta: { pinned: true }, cell: ({ row: { original: a } }) => <span className="font-medium">{display(a.name)}</span> },
      { id: "country", accessorFn: (a) => a.country ?? "", header: "Country", cell: ({ row: { original: a } }) => <CountryCell value={a.country} /> },
      { id: "contact", accessorFn: (a) => a.email ?? "", header: "Contact", enableSorting: false, cell: ({ row: { original: a } }) => <ContactCell email={a.email} phone={a.phone} /> },
      {
        id: "users",
        accessorFn: (a) => counts.get(a.agency_id)?.users ?? 0,
        header: "Users",
        meta: { numeric: true },
        cell: ({ row: { original: a } }) => countCell(counts.get(a.agency_id)?.users, users.isLoading, can("page.users") ? `/users?agency=${a.agency_id}` : undefined),
      },
      {
        id: "applicants",
        accessorFn: (a) => counts.get(a.agency_id)?.applicants ?? 0,
        header: "Applicants",
        meta: { numeric: true },
        cell: ({ row: { original: a } }) => countCell(counts.get(a.agency_id)?.applicants, perUser.isLoading, `/applicants?agency=${a.agency_id}`),
      },
      ...(manage
        ? [
            {
              id: "actions",
              header: () => <span className="sr-only">Actions</span>,
              enableSorting: false,
              enableHiding: false,
              size: 48,
              cell: ({ row: { original: a } }) => (
                <RowMenu label={a.name || "agency"} onEdit={() => setEditing(a)} destructive={{ label: "Delete", onSelect: () => setDeleting(a) }} />
              ),
            } satisfies ColumnDef<Agency, unknown>,
          ]
        : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [counts, users.isLoading, perUser.isLoading, manage],
  );

  const used = deleting ? counts.get(deleting.agency_id) : undefined;
  const inUse = Boolean(used?.users || used?.applicants);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agencies"
        description={manage ? "Your branches and sub-agents." : "Your branches and sub-agents. View only."}
        actions={
          manage && (
            <Button variant="primary" onClick={() => setEditing(null)}>
              <Plus /> New agency
            </Button>
          )
        }
      />
      <FilterBar searchPlaceholder="Search agencies" />
      <DataTable
        id="agencies"
        columns={columns}
        data={rows}
        getRowId={(a) => a.agency_id}
        isLoading={agencies.isLoading}
        error={agencies.error}
        onRetry={() => agencies.refetch()}
        onRowClick={manage ? (a) => setEditing(a) : undefined}
        empty={
          q ? (
            <NoResults onClear={() => url.clear(["q"])} />
          ) : (
            <EmptyState icon={<Network />} title="No agencies yet" description={manage ? "Add the offices that register applicants." : "Agencies added by your admin appear here."}>
              {manage && (
                <Button variant="primary" onClick={() => setEditing(null)}>
                  <Plus /> New agency
                </Button>
              )}
            </EmptyState>
          )
        }
        footer={<p className="border-t px-4 py-2.5 text-sm text-muted-foreground">{plural(rows.length, "agency", "agencies")}</p>}
      />
      {manage && <OrgFormDrawer kind="agency" open={editing !== undefined} onOpenChange={(o) => !o && setEditing(undefined)} org={editing} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name || "this agency"}?`}
        description={
          inUse
            ? `${deleting?.name} has ${plural(used?.users ?? 0, "active user")} and ${plural(used?.applicants ?? 0, "applicant")}. Their users lose access to its applicants. This cannot be undone.`
            : "The agency is removed from your account. This cannot be undone."
        }
        confirmText={inUse ? (deleting?.name ?? undefined) : undefined}
        onConfirm={() => deleting && remove.mutateAsync(deleting)}
      />
    </div>
  );
}

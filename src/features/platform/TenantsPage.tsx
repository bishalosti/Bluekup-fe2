import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarPlus, ExternalLink, Landmark, MoreHorizontal, Pencil, Plus, XCircle } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useTenants } from "@/api/queries";
import type { Manpower } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/shared/DataTable";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { Pill } from "@/components/shared/Pills";
import { EmptyState, NoResults } from "@/components/shared/States";
import { CountryCell } from "@/features/demands/cells";
import { matchesSearch, plural } from "@/features/setup/orgs";
import { useUrlState } from "@/hooks/useUrlState";
import { display, formatDate } from "@/lib/format";
import { CancelSubscriptionDialog, ExtendDialog } from "./SubscriptionCard";
import { SUB_LABEL, SUB_TONE, daysLeftText, subscriptionOf, type SubStatus } from "./tenant";

type Row = Manpower & { sub: ReturnType<typeof subscriptionOf> };

/** Tenants (spec 6.14): GET /manpowers, all client-side (no pagination on the API). */
export default function TenantsPage() {
  const can = useCan();
  const navigate = useNavigate();
  const url = useUrlState();
  const q = url.get("q");
  const status = url.getAll("status") as SubStatus[];
  const tenants = useTenants();
  const [dialog, setDialog] = useState<{ kind: "extend" | "cancel"; tenant: Manpower } | null>(null);

  const all = useMemo<Row[]>(() => (tenants.data ?? []).map((t) => ({ ...t, sub: subscriptionOf(t) })), [tenants.data]);
  const rows = useMemo(
    () => all.filter((t) => (!status.length || status.includes(t.sub.status)) && matchesSearch(q, t.name, t.email, t.country, t.subscription_type)),
    [all, q, status],
  );

  const columns = useMemo<ColumnDef<Row, unknown>[]>(
    () => [
      {
        id: "name",
        accessorFn: (t) => t.name ?? "",
        header: "Name",
        meta: { pinned: true },
        cell: ({ row: { original: t } }) => (
          <Link to={`/tenants/${t.manpower_id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
            {display(t.name)}
          </Link>
        ),
      },
      { id: "country", accessorFn: (t) => t.country ?? "", header: "Country", cell: ({ row: { original: t } }) => <CountryCell value={t.country} /> },
      { id: "email", accessorFn: (t) => t.email ?? "", header: "Admin email", cell: ({ row: { original: t } }) => display(t.email) },
      { id: "plan", accessorFn: (t) => t.subscription_type ?? "", header: "Plan", cell: ({ row: { original: t } }) => display(t.subscription_type) },
      {
        id: "end",
        accessorFn: (t) => t.subscription_end_date ?? "",
        header: "Subscription end",
        cell: ({ row: { original: t } }) => (
          <div className="leading-tight">
            <span className="tabular">{formatDate(t.sub.end)}</span>
            {t.sub.end && <span className="block text-xs text-muted-foreground">{daysLeftText(t.sub.daysLeft)}</span>}
          </div>
        ),
      },
      {
        id: "status",
        accessorFn: (t) => ["expired", "expiring", "active", "none"].indexOf(t.sub.status),
        header: "Status",
        cell: ({ row: { original: t } }) => (
          <Pill tone={SUB_TONE[t.sub.status]} dot>
            {SUB_LABEL[t.sub.status]}
          </Pill>
        ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        enableHiding: false,
        size: 48,
        cell: ({ row: { original: t } }) => (
          <TenantMenu
            tenant={t}
            onOpen={() => navigate(`/tenants/${t.manpower_id}`)}
            onEdit={() => navigate(`/tenants/${t.manpower_id}?edit=1`)}
            onExtend={() => setDialog({ kind: "extend", tenant: t })}
            onCancel={() => setDialog({ kind: "cancel", tenant: t })}
          />
        ),
      },
    ],
    [navigate],
  );

  const counts = useMemo(() => {
    const c: Record<SubStatus, number> = { active: 0, expiring: 0, expired: 0, none: 0 };
    for (const t of all) c[t.sub.status]++;
    return c;
  }, [all]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tenants"
        description="Recruitment agencies on Bluekup."
        actions={
          can("tenant.create") && (
            <Button variant="primary" asChild>
              <Link to="/tenants/new">
                <Plus /> New tenant
              </Link>
            </Button>
          )
        }
      />
      <FilterBar
        searchPlaceholder="Search tenants"
        filters={[
          {
            key: "status",
            label: "Status",
            multi: true,
            options: (["active", "expiring", "expired", "none"] as SubStatus[]).map((s) => ({ value: s, label: `${SUB_LABEL[s]} (${counts[s]})` })),
          },
        ]}
      />
      <DataTable
        id="tenants"
        columns={columns}
        data={rows}
        getRowId={(t) => t.manpower_id}
        isLoading={tenants.isLoading}
        error={tenants.error}
        onRetry={() => tenants.refetch()}
        onRowClick={(t) => navigate(`/tenants/${t.manpower_id}`)}
        empty={
          q || status.length ? (
            <NoResults onClear={() => url.clear(["q", "status"])} />
          ) : (
            <EmptyState icon={<Landmark />} title="No tenants yet" description="Create the first recruitment agency account.">
              <Button variant="primary" asChild>
                <Link to="/tenants/new">
                  <Plus /> New tenant
                </Link>
              </Button>
            </EmptyState>
          )
        }
        footer={<p className="border-t px-4 py-2.5 text-sm text-muted-foreground">{plural(rows.length, "tenant")}</p>}
      />
      {dialog && (
        <>
          <ExtendDialog tenant={dialog.tenant} open={dialog.kind === "extend"} onOpenChange={(o) => !o && setDialog(null)} />
          <CancelSubscriptionDialog tenant={dialog.tenant} open={dialog.kind === "cancel"} onOpenChange={(o) => !o && setDialog(null)} />
        </>
      )}
    </div>
  );
}


function TenantMenu({ tenant, onOpen, onEdit, onExtend, onCancel }: { tenant: Row; onOpen: () => void; onEdit: () => void; onExtend: () => void; onCancel: () => void }) {
  const live = tenant.sub.status === "active" || tenant.sub.status === "expiring";
  return (
    <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${tenant.name || "tenant"}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onOpen}>
            <ExternalLink /> Open
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onExtend}>
            <CalendarPlus /> Extend subscription
          </DropdownMenuItem>
          {live && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={onCancel}>
                <XCircle /> Cancel subscription
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

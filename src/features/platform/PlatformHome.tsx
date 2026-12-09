import { useMemo } from "react";
import { Link } from "react-router";
import { AlertTriangle, ArrowRight, Landmark, Plus } from "lucide-react";
import { useTenants } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/PageHeader";
import { Pill } from "@/components/shared/Pills";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EXPIRING_DAYS, SUB_LABEL, SUB_TONE, daysLeftText, subscriptionOf, type SubStatus } from "./tenant";

/**
 * Platform overview for Super Admin (spec 6.14). Tenant counts are computed from GET /manpowers;
 * platform KPIs beyond that (users, storage, billing) need B10 and are not shown.
 */
export default function PlatformHome() {
  const tenants = useTenants();
  const rows = useMemo(() => (tenants.data ?? []).map((t) => ({ ...t, sub: subscriptionOf(t) })), [tenants.data]);
  const count = (s?: SubStatus) => rows.filter((r) => !s || r.sub.status === s).length;
  const attention = rows
    .filter((r) => r.sub.status === "expiring" || r.sub.status === "expired")
    .sort((a, b) => (a.sub.daysLeft ?? 0) - (b.sub.daysLeft ?? 0));

  const tiles: { label: string; value: number; to: string; tone?: string }[] = [
    { label: "Tenants", value: count(), to: "/tenants" },
    { label: "Active", value: count("active") + count("expiring"), to: "/tenants?status=active&status=expiring" },
    { label: `Expiring in ${EXPIRING_DAYS} days`, value: count("expiring"), to: "/tenants?status=expiring", tone: "text-status-amber-fg" },
    { label: "Expired", value: count("expired"), to: "/tenants?status=expired", tone: "text-destructive" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform overview"
        description={formatDate(new Date())}
        actions={
          <Button variant="primary" asChild>
            <Link to="/tenants/new">
              <Plus /> New tenant
            </Link>
          </Button>
        }
      />
      {tenants.error ? (
        <ErrorState error={tenants.error} onRetry={() => tenants.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((t) => (
              <Link key={t.label} to={t.to} className="group rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <Card className="h-full p-4 transition-colors group-hover:bg-accent/50">
                  <p className="text-sm text-muted-foreground">{t.label}</p>
                  {tenants.isLoading ? (
                    <Skeleton className="mt-2 h-8 w-12" />
                  ) : (
                    <p className={cn("tabular mt-1 text-2xl font-semibold", t.value ? t.tone : undefined)}>{formatNumber(t.value)}</p>
                  )}
                </Card>
              </Link>
            ))}
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                <AlertTriangle className="size-4 text-status-amber-fg" aria-hidden /> Needs attention
              </h2>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/tenants">
                  All tenants <ArrowRight />
                </Link>
              </Button>
            </div>
            {tenants.isLoading ? (
              <div className="space-y-3 p-5">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-1/2" />
              </div>
            ) : !rows.length ? (
              <EmptyState compact icon={<Landmark />} title="No tenants yet" description="Create the first recruitment agency account." />
            ) : !attention.length ? (
              <p className="px-5 py-6 text-sm text-muted-foreground">Every subscription has more than {EXPIRING_DAYS} days left.</p>
            ) : (
              <ul>
                {attention.map((t) => (
                  <li key={t.manpower_id} className="border-b last:border-0">
                    <Link to={`/tenants/${t.manpower_id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{t.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.subscription_type || "No plan"} · ends {formatDate(t.sub.end)}
                        </p>
                      </div>
                      <span className="tabular hidden text-sm text-muted-foreground sm:block">{daysLeftText(t.sub.daysLeft)}</span>
                      <Pill tone={SUB_TONE[t.sub.status]} dot>
                        {SUB_LABEL[t.sub.status]}
                      </Pill>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="text-xs text-muted-foreground">Users, storage and billing per tenant appear here once the platform endpoints exist.</p>
        </>
      )}
    </div>
  );
}

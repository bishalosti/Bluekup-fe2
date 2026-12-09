import { History } from "lucide-react";
import { useApplicantHistories } from "@/api/queries";
import type { ApplicantDetail } from "@/api/types";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SelectionPill, StatusPill } from "@/components/shared/Pills";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { formatDateTime, parseDate } from "@/lib/format";

/**
 * Merged status history across demands, newest first (spec 6.5).
 * Mounted only when the tab opens, so history loads lazily and then stays cached.
 */
export function TimelineTab({ applicant }: { applicant: ApplicantDetail }) {
  const demands = applicant.demands;
  const results = useApplicantHistories(applicant.applicant_id, demands.map((d) => d.demand_id), true);

  if (demands.length === 0) {
    return (
      <Card>
        <EmptyState icon={<History />} title="No history yet" description="Status changes appear here once the applicant is on a demand." />
      </Card>
    );
  }

  const loading = results.some((r) => r.isLoading);
  const failed = results.find((r) => r.error);
  const entries = results
    .flatMap((r, i) => (r.data ?? []).map((e) => ({ ...e, demandTitle: demands[i].demand_title || "Demand" })))
    .sort((a, b) => (parseDate(b.updated_at)?.getTime() ?? 0) - (parseDate(a.updated_at)?.getTime() ?? 0));

  if (loading && entries.length === 0) {
    return (
      <Card className="space-y-5 p-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-8 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-72" />
            </div>
          </div>
        ))}
      </Card>
    );
  }

  if (failed && entries.length === 0) return <Card><ErrorState error={failed.error} onRetry={() => results.forEach((r) => r.refetch())} /></Card>;
  if (entries.length === 0) return <Card><EmptyState icon={<History />} title="No changes recorded yet" /></Card>;

  return (
    <Card className="p-5">
      <ol className="relative space-y-6 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-border">
        {entries.map((e, i) => (
          <li key={`${e.updated_at}-${i}`} className="relative flex gap-3">
            <Avatar name={e.updated_by} className="z-10 size-8 ring-4 ring-card" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-sm">
                <span className="font-medium">{e.updated_by || "Someone"}</span> <span className="text-muted-foreground">updated</span>{" "}
                <span className="font-medium">{e.demandTitle}</span>
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {e.status && <StatusPill status={e.status} />}
                {e.selection && <SelectionPill selection={e.selection} />}
              </div>
              {e.remarks && <p className="rounded-[var(--radius-control)] bg-muted px-3 py-2 text-sm">{e.remarks}</p>}
              <p className="text-xs text-muted-foreground">{formatDateTime(e.updated_at)}</p>
            </div>
          </li>
        ))}
      </ol>
      {failed && <p className="mt-4 text-xs text-destructive">Some history could not be loaded.</p>}
    </Card>
  );
}

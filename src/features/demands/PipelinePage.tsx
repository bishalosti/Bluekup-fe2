import { useEffect, useMemo } from "react";
import { Link } from "react-router";
import { ExternalLink, KanbanSquare } from "lucide-react";
import { useCompanies, useDemand, useEveryDemand } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/shared/Combobox";
import { PageHeader } from "@/components/shared/PageHeader";
import { DemandStatusPill } from "@/components/shared/Pills";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { formatDate } from "@/lib/format";
import { PipelineBoard } from "./page/PipelineBoard";

/**
 * Pipeline (spec 5.1): the Kanban board of one demand, with a demand picker.
 * Reuses the demand page's board, so moves, keyboard drag and filters behave the same.
 */
export default function PipelinePage() {
  const url = useUrlState();
  const demandId = url.get("demand");
  const demands = useEveryDemand();
  const companies = useCompanies();
  const companyName = useMemo(() => new Map((companies.data ?? []).map((c) => [c.company_id, c.name ?? ""])), [companies.data]);

  // Active demands first, newest first.
  const sorted = useMemo(
    () =>
      [...(demands.data ?? [])].sort(
        (a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE") || (b.created_at ?? "").localeCompare(a.created_at ?? ""),
      ),
    [demands.data],
  );
  const options = sorted.map((d) => ({
    value: d.demand_id,
    label: d.title || "Untitled demand",
    keywords: [companyName.get(d.company_id ?? "") ?? ""],
    hint: [companyName.get(d.company_id ?? ""), d.status === "ACTIVE" ? null : d.status?.toLowerCase()].filter(Boolean).join(" · "),
  }));

  // Open the most recent active demand when none is chosen.
  useEffect(() => {
    if (!demandId && sorted[0]) url.set({ demand: sorted[0].demand_id });
  }, [demandId, sorted, url]);

  const demand = useDemand(demandId);
  const d = demand.data;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pipeline"
        description="Where every worker is, by stage."
        actions={
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
            {d && <DemandStatusPill status={d.status} />}
            {d?.expired_date && <span className="hidden text-sm whitespace-nowrap text-muted-foreground xl:inline">Expires {formatDate(d.expired_date)}</span>}
            <div className="w-full min-w-0 sm:w-72 lg:w-80">
              <Combobox
                id="pipeline-demand"
                aria-label="Demand"
                options={options}
                value={demandId ?? null}
                // Changing demand resets the board filters, which belong to the previous demand.
                onChange={(v) => url.set({ demand: v, pos: null, sel: null, q: null })}
                loading={demands.isLoading}
                error={Boolean(demands.error)}
                placeholder="Choose a demand"
                searchPlaceholder="Search demands or companies"
              />
            </div>
            {d && (
              <Button variant="secondary" size="icon" asChild>
                <Link to={`/demands/${d.demand_id}`} aria-label="Open demand" title="Open demand">
                  <ExternalLink />
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {demands.error ? (
        <ErrorState error={demands.error} onRetry={() => demands.refetch()} />
      ) : !demands.isLoading && !sorted.length ? (
        <Card>
          <EmptyState icon={<KanbanSquare />} title="No demands yet" description="The board shows the workers on a demand, once there is one." />
        </Card>
      ) : demand.isLoading || (!d && demands.isLoading) ? (
        <div className="flex gap-3 overflow-hidden" aria-busy="true" aria-label="Loading board">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-72 w-64 shrink-0" />
          ))}
        </div>
      ) : demand.error ? (
        <ErrorState error={demand.error} onRetry={() => demand.refetch()} />
      ) : d ? (
        <PipelineBoard demand={d} />
      ) : null}
    </div>
  );
}

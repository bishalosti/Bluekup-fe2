import { useMemo } from "react";
import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { CandidateGrid } from "./CandidateGrid";
import { useCompanyPortfolio } from "./portfolio";

/**
 * Candidates (Company, spec 5.1): everyone on the company's own demands, from the demand details.
 * GET /applicants is never called for Company: the API does not scope it to own demands yet (B1).
 */
export default function CompanyCandidates() {
  const p = useCompanyPortfolio();
  const demandOptions = useMemo(
    () => p.rows.filter((r) => r.detail?.applicants.length).map((r) => ({ value: r.demand.demand_id, label: r.demand.title || "Untitled demand" })),
    [p.rows],
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Candidates" description="Everyone the agency has put forward for your demands." />
      {p.error ? (
        <ErrorState error={p.error} onRetry={p.refetch} />
      ) : (
        <CandidateGrid
          entries={p.candidates}
          isLoading={p.isLoading}
          mode="all"
          demandOptions={demandOptions}
          empty={
            <Card>
              <EmptyState icon={<Users />} title="No candidates yet" description="When the agency puts candidates forward for your demands, they appear here." />
            </Card>
          }
        />
      )}
    </div>
  );
}

import { useMemo } from "react";
import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import * as ep from "@/api/endpoints";
import { keys, staleTimes } from "@/api/keys";
import { useEveryDemand } from "@/api/queries";
import type { Demand, DemandApplicantSummary, DemandDetail } from "@/api/types";
import { filledSeats, totalSeats } from "@/features/demands/model";

/**
 * The Company portal's data (spec 6.9, F12): GET /demands (all pages, scoped to the company by the API)
 * plus GET /demands/{id} for each. Home counts, My demands, Candidates and the applicant route guard (F18)
 * all read this one set of caches. The demand details share `keys.demand(id)` with the demand page, so an
 * optimistic selection change shows everywhere at once. /users/me/dashboard is never called for Company.
 */

export interface CandidateEntry {
  applicant: DemandApplicantSummary;
  demand: DemandDetail;
}

export interface DemandRow {
  demand: Demand;
  detail?: DemandDetail;
  /** Seats across positions. */
  seats: number;
  /** Selected and not withdrawn; null until the detail loads. */
  selected: number | null;
  /** Candidates on the demand (not withdrawn); null until the detail loads. */
  candidates: number | null;
  toReview: number | null;
}

/** A candidate still waiting for the company's decision: selection PROCESSING (or not set yet). */
export const isToReview = (a: DemandApplicantSummary) => !a.cancelled && (a.selection === "PROCESSING" || !a.selection);
export const isOpenDemand = (d: Pick<Demand, "status">) => d.status === "ACTIVE";

/** Module-level so TanStack only re-runs it when a result changes (an inline combine runs every render). */
function combineDetails(results: UseQueryResult<DemandDetail>[]) {
  return {
    data: results.map((q) => q.data),
    loading: results.some((q) => q.isLoading),
    error: results.find((q) => q.error)?.error ?? null,
    refetchFailed: () => results.forEach((q) => q.error && void q.refetch()),
  };
}

export function useCompanyPortfolio() {
  const list = useEveryDemand();
  const demands = useMemo(() => list.data ?? [], [list.data]);

  const details = useQueries({
    queries: demands.map((d) => ({
      queryKey: keys.demand(d.demand_id),
      queryFn: () => ep.demands.get(d.demand_id),
      staleTime: staleTimes.demand,
    })),
    combine: combineDetails,
  });
  const detailData = details.data;
  const detailsLoading = details.loading;
  const detailError = details.error;

  const value = useMemo(() => {
    const rows: DemandRow[] = demands.map((demand, i) => {
      const detail = detailData[i];
      const live = detail?.applicants.filter((a) => !a.cancelled);
      return {
        demand,
        detail,
        seats: totalSeats(detail ?? demand),
        selected: detail ? filledSeats(detail.applicants) : null,
        candidates: live ? live.length : null,
        // Decisions are closed on completed or cancelled demands, so nothing is "to review" there.
        toReview: live ? (isOpenDemand(demand) ? live.filter(isToReview).length : 0) : null,
      };
    });

    const candidates: CandidateEntry[] = [];
    const byApplicant = new Map<string, CandidateEntry[]>();
    for (const r of rows) {
      for (const a of r.detail?.applicants ?? []) {
        const entry = { applicant: a, demand: r.detail! };
        candidates.push(entry);
        byApplicant.set(a.applicant_id, [...(byApplicant.get(a.applicant_id) ?? []), entry]);
      }
    }

    const live = candidates.filter((c) => !c.applicant.cancelled);
    const counts = {
      activeDemands: demands.filter(isOpenDemand).length,
      // "To review" only counts open demands: a decision on a closed demand is no longer useful.
      toReview: live.filter((c) => isOpenDemand(c.demand) && isToReview(c.applicant)).length,
      selected: live.filter((c) => c.applicant.selection === "SELECTED").length,
      deployed: live.filter((c) => c.applicant.status === "DEPLOYED").length,
    };
    return { rows, candidates, byApplicant, counts };
  }, [demands, detailData]);

  return {
    ...value,
    isLoading: list.isLoading || (demands.length > 0 && detailsLoading && value.candidates.length === 0),
    /** Details still arriving after the list (counts may grow). */
    isFetchingDetails: detailsLoading,
    error: list.error ?? (detailData.every((d) => !d) ? detailError : null),
    /** Some (not all) demand details failed. */
    partialError: detailError && detailData.some(Boolean) ? detailError : null,
    refetch: () => {
      void list.refetch();
      details.refetchFailed();
    },
  };
}

/**
 * Route guard data for F18: is this applicant on one of the company's demands?
 * Resolves from the company's own demand details, before any GET /applicants/{id} is made.
 */
export function useCandidateScope(applicantId: string | undefined) {
  const p = useCompanyPortfolio();
  const entries = applicantId ? (p.byApplicant.get(applicantId) ?? []) : [];
  const settled = !p.isLoading && !p.isFetchingDetails;
  return {
    entries,
    /** True as soon as one of the company's demands lists the applicant. */
    allowed: entries.length > 0,
    /** All demand details have loaded and none lists the applicant. */
    denied: settled && !p.error && entries.length === 0,
    isLoading: entries.length === 0 && !settled,
    error: entries.length === 0 ? p.error : null,
    refetch: p.refetch,
  };
}

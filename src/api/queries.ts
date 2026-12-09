import { keepPreviousData, useInfiniteQuery, useQueries, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { can, type Action } from "@/auth/permissions";
import { useSession } from "@/auth/session";
import * as ep from "./endpoints";
import { keys, staleTimes } from "./keys";
import type * as T from "./types";

/**
 * Query hooks. Every hook checks the permission map before it runs (spec 4.1 "No forbidden calls"),
 * so a role never calls an endpoint the API would reject.
 */

function useAllowed(action: Action) {
  const role = useSession((s) => s.user?.role ?? null);
  return can(role, action);
}

/* ---------- Session and reference data (loaded once, reused everywhere) ---------- */

export function useMe() {
  return useQuery({ queryKey: keys.me(), queryFn: ep.users.me, staleTime: staleTimes.me, enabled: useAllowed("me.view") });
}

/** The signed-in user's own tenant (not for Super Admin, who has no manpower_id). */
export function useOwnManpower() {
  const manpowerId = useSession((s) => s.user?.manpowerId);
  const allowed = useAllowed("tenant.view");
  return useQuery({
    queryKey: keys.manpower(manpowerId ?? ""),
    queryFn: () => ep.manpowers.get(manpowerId!),
    staleTime: staleTimes.manpower,
    enabled: allowed && Boolean(manpowerId),
  });
}

export function usePositions(opts: { enabled?: boolean } = {}) {
  const allowed = useAllowed("position.list");
  return useQuery({
    queryKey: keys.positions(),
    queryFn: ep.positions.list,
    staleTime: staleTimes.positions,
    enabled: allowed && opts.enabled !== false,
  });
}

export function useAgencies(opts: { enabled?: boolean } = {}) {
  const allowed = useAllowed("agency.list");
  return useQuery({
    queryKey: keys.agencies(),
    queryFn: ep.agencies.list,
    staleTime: staleTimes.agencies,
    enabled: allowed && opts.enabled !== false,
  });
}

export function useCompanies(opts: { enabled?: boolean } = {}) {
  const allowed = useAllowed("company.list");
  return useQuery({
    queryKey: keys.companies(),
    queryFn: ep.companies.list,
    staleTime: staleTimes.companies,
    enabled: allowed && opts.enabled !== false,
  });
}

export function useNationalities(opts: { enabled?: boolean } = {}) {
  const allowed = useAllowed("nationality.list");
  return useQuery({
    queryKey: keys.nationalities(),
    queryFn: ep.nationalities.list,
    staleTime: staleTimes.nationalities,
    gcTime: staleTimes.nationalities,
    enabled: allowed && opts.enabled !== false,
  });
}

export function useCvTemplates(manpowerIdOverride?: string) {
  const own = useSession((s) => s.user?.manpowerId);
  const manpowerId = manpowerIdOverride ?? own;
  const allowed = useAllowed("cvTemplate.view");
  return useQuery({
    queryKey: keys.cvTemplates(manpowerId ?? ""),
    queryFn: () => ep.manpowers.cvTemplates(manpowerId!),
    staleTime: staleTimes.cvTemplates,
    enabled: allowed && Boolean(manpowerId),
  });
}

export function useUsers() {
  return useQuery({ queryKey: keys.users(), queryFn: ep.users.list, staleTime: staleTimes.users, enabled: useAllowed("user.list") });
}

export function useTenants() {
  return useQuery({
    queryKey: keys.tenants(),
    queryFn: ep.manpowers.list,
    staleTime: staleTimes.tenants,
    enabled: useAllowed("tenant.list"),
  });
}

/** One tenant (Super Admin tenant page). Seeded from the tenants list when it is cached. */
export function useTenant(manpowerId: string | undefined) {
  const allowed = useAllowed("tenant.list");
  const qc = useQueryClient();
  return useQuery({
    queryKey: keys.manpower(manpowerId ?? ""),
    queryFn: () => ep.manpowers.get(manpowerId!),
    staleTime: staleTimes.manpower,
    enabled: allowed && Boolean(manpowerId),
    initialData: () => qc.getQueryData<T.Manpower[]>(keys.tenants())?.find((t) => t.manpower_id === manpowerId),
    initialDataUpdatedAt: () => qc.getQueryState(keys.tenants())?.dataUpdatedAt,
  });
}

export function useDashboard() {
  return useQuery({
    queryKey: keys.dashboard(),
    queryFn: ep.users.dashboard,
    staleTime: staleTimes.dashboard,
    refetchOnWindowFocus: true, // background refresh for dashboard (spec 4.1)
    enabled: useAllowed("dashboard.view"),
  });
}

/* ---------- Cursor lists (spec 4.3) ---------- */

/** Rows per page options for large lists; `limit` max is 100. */
export const PAGE_SIZES = [25, 50, 100] as const;

interface CursorListOptions<I> {
  queryKey: QueryKey;
  fetchPage: (cursor: string | null) => Promise<T.CursorPage<I>>;
  staleTime: number;
  enabled: boolean;
}

/**
 * Infinite cursor list. Keeps the previous rows while a new filter loads (no blank flash);
 * pages render them dimmed using `isPlaceholderData`.
 */
export function useCursorList<I>({ queryKey, fetchPage, staleTime, enabled }: CursorListOptions<I>) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.pagination.has_more ? last.pagination.next_cursor : undefined),
    placeholderData: keepPreviousData,
    staleTime,
    refetchOnWindowFocus: true, // background refresh for lists (spec 4.1)
    enabled,
  });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  return { ...query, items };
}

export function useApplicantsList(filters: { search?: string; agency_id?: string; limit?: number }) {
  const role = useSession((s) => s.user?.role);
  // Agency scope is forced by the token; never send agency_id for Agency users (spec 4.1).
  const f = role === "agency" ? { ...filters, agency_id: undefined } : filters;
  return useCursorList({
    queryKey: keys.applicants(f),
    fetchPage: (cursor) => ep.applicants.list({ ...f, cursor }),
    staleTime: staleTimes.applicants,
    enabled: can(role, "applicant.view") && role !== "company",
  });
}

export function useDemandsList(filters: Omit<T.DemandListParams, "cursor">, opts: { enabled?: boolean } = {}) {
  const role = useSession((s) => s.user?.role);
  const f = role === "agency" ? { ...filters, agency_id: undefined } : filters;
  return useCursorList({
    queryKey: keys.demands(f),
    fetchPage: (cursor) => ep.demands.list({ ...f, cursor }),
    staleTime: staleTimes.demands,
    enabled: can(role, "demand.view") && opts.enabled !== false,
  });
}

export function useEventsList(filters: Omit<T.EventListParams, "cursor">, opts: { enabled?: boolean } = {}) {
  const role = useSession((s) => s.user?.role);
  // Super Admin has events.view* but no tenant; needs a tenant picker (spec 5.2 footnote), so no call.
  const enabled = can(role, "events.view") && role !== "super_admin" && opts.enabled !== false;
  return useCursorList({
    queryKey: keys.events(filters),
    fetchPage: (cursor) => ep.events.list({ ...filters, cursor }),
    staleTime: staleTimes.events,
    enabled,
  });
}

/**
 * Every demand the user can see, all pages in one cache entry. Used by the Company portal, where the
 * API scopes the list to the company's own demands (SRS 8.2) and a company has a handful of them.
 */
export function useEveryDemand(opts: { enabled?: boolean } = {}) {
  const allowed = useAllowed("demand.view");
  return useQuery({
    queryKey: keys.demandsEvery(),
    queryFn: () => allPages((cursor) => ep.demands.list({ limit: 100, cursor })),
    staleTime: staleTimes.demands,
    refetchOnWindowFocus: true,
    enabled: allowed && opts.enabled !== false,
  });
}

/** Every event in a date range (all pages, capped). Staff only; Super Admin has no tenant to ask about. */
export function useEventsRange(filters: Omit<T.EventListParams, "cursor" | "limit">, opts: { enabled?: boolean; cap?: number } = {}) {
  const role = useSession((s) => s.user?.role);
  return useQuery({
    queryKey: keys.eventsRange(filters),
    queryFn: () => allPages((cursor) => ep.events.list({ ...filters, limit: 100, cursor }), opts.cap ?? 2000),
    staleTime: staleTimes.events,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
    enabled: can(role, "events.view") && role !== "super_admin" && opts.enabled !== false,
  });
}

/** POST /applicants/report as a cursor list (Reports). Staff only. */
export function useReportList(body: Omit<T.ApplicantReportRequest, "cursor">, opts: { enabled?: boolean } = {}) {
  const role = useSession((s) => s.user?.role);
  const b = role === "agency" ? { ...body, agency_id: undefined } : body;
  return useCursorList({
    queryKey: keys.report(b),
    fetchPage: (cursor) => ep.applicants.report({ ...b, cursor }),
    staleTime: staleTimes.report,
    enabled: can(role, "applicant.search") && opts.enabled !== false,
  });
}

/** Every page of POST /applicants/report, capped (Home attention list). */
export function useReportAll(body: Omit<T.ApplicantReportRequest, "cursor" | "limit">, cap: number, opts: { enabled?: boolean } = {}) {
  const role = useSession((s) => s.user?.role);
  const b = role === "agency" ? { ...body, agency_id: undefined } : body;
  return useQuery({
    queryKey: keys.reportAll(b, cap),
    queryFn: async () => {
      const items = await allPages((cursor) => ep.applicants.report({ ...b, limit: 100, cursor }), cap);
      return { items: items.slice(0, cap), capped: items.length >= cap };
    },
    staleTime: staleTimes.report,
    enabled: can(role, "applicant.search") && opts.enabled !== false,
  });
}

/** Every page of POST /applicants/searches, capped. Staff only. */
export function useSearchAll(body: Omit<T.ApplicantSearchRequest, "cursor" | "limit">, opts: { enabled?: boolean; cap?: number } = {}) {
  const role = useSession((s) => s.user?.role);
  const b = role === "agency" ? { ...body, agency_id: undefined } : body;
  return useQuery({
    queryKey: keys.searchAll(b),
    queryFn: () => allPages((cursor) => ep.applicants.search({ ...b, limit: 100, cursor }), opts.cap ?? 3000),
    staleTime: staleTimes.search,
    enabled: can(role, "applicant.search") && opts.enabled !== false,
  });
}

/** Analytics (spec 6.12). Super Admin has analytics.view* but no tenant, so it never calls these. */
function useAnalyticsAllowed() {
  const role = useSession((s) => s.user?.role);
  return can(role, "analytics.view") && role !== "super_admin";
}

export function useAgencyStatusCounts() {
  return useQuery({
    queryKey: keys.analytics("agency-status-counts"),
    queryFn: ep.analytics.agencyStatusCounts,
    staleTime: staleTimes.analytics,
    refetchOnWindowFocus: true,
    enabled: useAnalyticsAllowed(),
  });
}

export function useApplicantsPerUser() {
  return useQuery({
    queryKey: keys.analytics("applicants-per-user"),
    queryFn: ep.analytics.applicantsPerUser,
    staleTime: staleTimes.analytics,
    refetchOnWindowFocus: true,
    enabled: useAnalyticsAllowed(),
  });
}

/* ---------- Single resources ---------- */

/** Applicant detail: fetched once; every profile tab reads from this cache (spec 4.1). */
export function useApplicant(applicantId: string | undefined, opts: { enabled?: boolean } = {}) {
  const allowed = useAllowed("applicant.view");
  return useQuery({
    queryKey: keys.applicant(applicantId ?? ""),
    queryFn: () => ep.applicants.get(applicantId!),
    staleTime: staleTimes.applicant,
    enabled: allowed && Boolean(applicantId) && opts.enabled !== false,
  });
}

export function useDemand(demandId: string | undefined) {
  const allowed = useAllowed("demand.view");
  return useQuery({
    queryKey: keys.demand(demandId ?? ""),
    queryFn: () => ep.demands.get(demandId!),
    staleTime: staleTimes.demand,
    enabled: allowed && Boolean(demandId),
  });
}

/** POST /applicants/searches as a cursor list (nationality, stage and demand filters). Staff only. */
export function useApplicantSearchList(body: Omit<T.ApplicantSearchRequest, "cursor">, opts: { enabled?: boolean } = {}) {
  const role = useSession((s) => s.user?.role);
  const b = role === "agency" ? { ...body, agency_id: undefined } : body;
  return useCursorList({
    queryKey: keys.search(b),
    fetchPage: (cursor) => ep.applicants.search({ ...b, cursor }),
    staleTime: staleTimes.search,
    enabled: can(role, "applicant.search") && opts.enabled !== false,
  });
}

/** Status history for each of an applicant's demands; loads only when `enabled` (first open of the tab). */
export function useApplicantHistories(applicantId: string, demandIds: string[], enabled: boolean) {
  return useQueries({
    queries: demandIds.map((demandId) => ({
      queryKey: keys.applicantHistory(applicantId, demandId),
      queryFn: () => ep.applicants.statusHistory(applicantId, demandId),
      staleTime: staleTimes.applicantHistory,
      enabled,
    })),
  });
}

/** Stored document objects; loads only when the Documents tab first opens. */
export function useApplicantDocuments(applicantId: string, enabled: boolean) {
  const allowed = useAllowed("applicant.view");
  return useQuery({
    queryKey: keys.applicantDocuments(applicantId),
    queryFn: () => ep.applicants.documents(applicantId),
    staleTime: staleTimes.applicantDocuments,
    enabled: allowed && enabled,
  });
}

/** Email log for a demand. Admin only: never fetched for other roles (spec F10). */
export function useDemandEmailLogs(demandId: string, enabled: boolean) {
  const allowed = useAllowed("demand.email.logs");
  return useQuery({
    queryKey: keys.demandEmailLogs(demandId),
    queryFn: () => ep.demands.emailLogs(demandId),
    staleTime: staleTimes.demand,
    enabled: allowed && enabled,
  });
}

export async function allPages<I>(fetch: (cursor: string | null) => Promise<T.CursorPage<I>>, max = 1000) {
  const out: I[] = [];
  let cursor: string | null = null;
  do {
    const page = await fetch(cursor);
    out.push(...page.items);
    cursor = page.pagination.has_more ? page.pagination.next_cursor : null;
  } while (cursor && out.length < max);
  return out;
}

export interface DemandApplicantExtra {
  trc_status?: string | null;
  next_date?: { label: string; date: string } | null;
}

/**
 * TRC and the next key date per applicant on a demand. The demand detail lacks both (SRS 8.3), so they come from
 * POST /applicants/searches (TRC) and POST /applicants/report (dates). Staff only; loads when the Applicants tab opens.
 */
export function useDemandApplicantExtras(demandId: string, enabled: boolean) {
  const allowed = useAllowed("applicant.search");
  return useQuery({
    queryKey: keys.demandExtras(demandId),
    staleTime: staleTimes.demand,
    enabled: allowed && enabled,
    queryFn: async () => {
      const [search, report] = await Promise.all([
        allPages((cursor) => ep.applicants.search({ demand_id: demandId, limit: 100, cursor })).catch(() => [] as T.ApplicantSearchItem[]),
        allPages((cursor) => ep.applicants.report({ demand_ids: [demandId], limit: 100, cursor })).catch(() => [] as T.ApplicantReportItem[]),
      ]);
      const today = new Date().toISOString().slice(0, 10);
      const map: Record<string, DemandApplicantExtra> = {};
      for (const s of search) if (!s.demand_id || s.demand_id === demandId) map[s.applicant_id] = { ...map[s.applicant_id], trc_status: s.trc_status };
      for (const r of report) {
        const dates = [
          { label: "Appointment", date: r.appointment_date },
          { label: "Flight", date: r.flight_date },
        ]
          .filter((d): d is { label: string; date: string } => Boolean(d.date && d.date >= today))
          .sort((a, b) => a.date.localeCompare(b.date));
        map[r.applicant_id] = { ...map[r.applicant_id], next_date: dates[0] ?? null };
      }
      return map;
    },
  });
}

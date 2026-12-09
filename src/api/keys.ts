import type * as T from "./types";

/** Query keys and staleTimes from spec 4.2. */
const MIN = 60_000;

export const staleTimes = {
  me: 10 * MIN,
  manpower: 10 * MIN,
  positions: 10 * MIN,
  agencies: 10 * MIN,
  companies: 10 * MIN,
  nationalities: 24 * 60 * MIN,
  cvTemplates: 10 * MIN,
  dashboard: MIN,
  applicants: 30_000,
  applicant: 30_000,
  applicantHistory: 30_000,
  applicantDocuments: MIN,
  demands: 30_000,
  demand: 30_000,
  events: MIN,
  search: 30_000,
  report: 30_000,
  analytics: MIN,
  // Small catalogs not listed in 4.2, treated as reference data
  users: 10 * MIN,
  tenants: 10 * MIN,
} as const;

export const keys = {
  me: () => ["me"] as const,
  manpower: (id: string) => ["manpower", id] as const,
  tenants: () => ["manpowers"] as const,
  positions: () => ["positions"] as const,
  agencies: () => ["agencies"] as const,
  companies: () => ["companies"] as const,
  nationalities: () => ["nationalities"] as const,
  users: () => ["users"] as const,
  cvTemplates: (manpowerId: string) => ["cvTemplates", manpowerId] as const,
  dashboard: () => ["dashboard"] as const,

  applicantsAll: () => ["applicants"] as const,
  applicants: (filters: { search?: string; agency_id?: string; limit?: number }) => ["applicants", filters] as const,
  applicant: (id: string) => ["applicant", id] as const,
  applicantHistory: (id: string, demandId: string) => ["applicant", id, "history", demandId] as const,
  applicantDocuments: (id: string) => ["applicant", id, "documents"] as const,
  /** Own prefix: invalidating the applicant must not re-request the photo link. */
  applicantPhoto: (id: string, fileName: string) => ["applicantPhoto", id, fileName] as const,

  demandsAll: () => ["demands"] as const,
  /** Every page of GET /demands in one entry (Company portal: a company has few demands). */
  demandsEvery: () => ["demands", "every"] as const,
  demands: (filters: Omit<T.DemandListParams, "cursor">) => ["demands", filters] as const,
  demand: (id: string) => ["demand", id] as const,
  demandEmailLogs: (id: string) => ["demand", id, "emailLogs"] as const,
  demandExtras: (id: string) => ["demand", id, "extras"] as const,

  eventsAll: () => ["events"] as const,
  events: (filters: Omit<T.EventListParams, "cursor">) => ["events", filters] as const,
  /** Every page of a date range (calendar week and month, home agenda). */
  eventsRange: (filters: Omit<T.EventListParams, "cursor" | "limit">) => ["events", "range", filters] as const,
  search: (body: Omit<T.ApplicantSearchRequest, "cursor">) => ["search", body] as const,
  report: (body: Omit<T.ApplicantReportRequest, "cursor">) => ["report", body] as const,
  /** Every page of a search, as a lookup (Reports enrichment, Home attention list). */
  searchAll: (body: Omit<T.ApplicantSearchRequest, "cursor" | "limit">) => ["search", "all", body] as const,
  reportAll: (body: Omit<T.ApplicantReportRequest, "cursor" | "limit">, cap: number) => ["report", "all", cap, body] as const,
  analytics: (name: "agency-status-counts" | "applicants-per-user") => ["analytics", name] as const,
};

import type { ApplicantReportItem, ApplicantReportRequest, ApplicantSearchRequest, Demand } from "@/api/types";
import { STAGE_BY_ID, STAGES, type StageId } from "@/lib/status";

/** Reports (spec 6.11). Filters live in the URL under these keys (saved views store them). */
export const REPORT_KEYS = ["preset", "company", "demand", "position", "stage", "status", "selection", "agency", "from", "to", "nationality"] as const;

export type PresetId = "candidates" | "visa" | "travel";

/** A report row, joined with the applicant email and nationality from POST /applicants/searches. */
export type ReportRow = ApplicantReportItem & { email?: string | null; nationality?: string | null };

export interface ReportColumn {
  id: string;
  label: string;
  /** CSV value. Dates are exported as "12 Jan 2026". */
  kind: "text" | "date" | "number" | "position" | "nationality";
  get: (r: ReportRow) => string | number | null | undefined;
}

export const REPORT_COLUMNS: ReportColumn[] = [
  { id: "name", label: "Name", kind: "text", get: (r) => r.name },
  { id: "pp_number", label: "Passport", kind: "text", get: (r) => r.pp_number },
  { id: "phone", label: "Phone", kind: "text", get: (r) => r.phone },
  // Spec 6.11 fix: the applicant's own email (from the search), never the referrer.
  { id: "email", label: "Applicant email", kind: "text", get: (r) => r.email },
  { id: "nationality", label: "Nationality", kind: "nationality", get: (r) => r.nationality },
  { id: "position", label: "Position", kind: "position", get: (r) => r.position },
  { id: "age", label: "Age", kind: "number", get: (r) => r.age },
  { id: "demand_name", label: "Demand", kind: "text", get: (r) => r.demand_name },
  { id: "agency_name", label: "Agency", kind: "text", get: (r) => r.agency_name },
  { id: "pp_expiry_date", label: "Passport expiry", kind: "date", get: (r) => r.pp_expiry_date },
  { id: "offer_letter_received_date", label: "Offer letter date", kind: "date", get: (r) => r.offer_letter_received_date },
  { id: "visa_received_date", label: "Visa date", kind: "date", get: (r) => r.visa_received_date },
  { id: "appointment_date", label: "Appointment date", kind: "date", get: (r) => r.appointment_date },
  { id: "flight_date", label: "Flight date", kind: "date", get: (r) => r.flight_date },
  { id: "pcc_issue_date", label: "PCC issued", kind: "date", get: (r) => r.pcc_issue_date },
  { id: "pcc_expiry_date", label: "PCC expiry", kind: "date", get: (r) => r.pcc_expiry_date },
  { id: "refer", label: "Referred by", kind: "text", get: (r) => r.refer },
];

export const PRESETS: Record<PresetId, { label: string; description: string; columns: string[] }> = {
  candidates: {
    label: "Candidate list",
    description: "Who they are and how to reach them",
    columns: ["name", "pp_number", "phone", "email", "nationality", "position", "age", "demand_name", "agency_name", "refer"],
  },
  visa: {
    label: "Visa tracker",
    description: "Offer, visa and PCC dates",
    columns: ["name", "pp_number", "position", "demand_name", "agency_name", "pp_expiry_date", "offer_letter_received_date", "visa_received_date", "pcc_issue_date", "pcc_expiry_date"],
  },
  travel: {
    label: "Travel list",
    description: "Appointments and flights",
    columns: ["name", "pp_number", "phone", "position", "demand_name", "agency_name", "visa_received_date", "appointment_date", "flight_date"],
  },
};

export const presetOf = (v?: string): PresetId => (v && v in PRESETS ? (v as PresetId) : "candidates");
export const hiddenFor = (p: PresetId) => REPORT_COLUMNS.map((c) => c.id).filter((id) => !PRESETS[p].columns.includes(id));

export interface ReportFilters {
  companyId?: string;
  demandIds: string[];
  positionIds: string[];
  stages: StageId[];
  statuses: string[];
  selection?: string;
  agencyId?: string;
  from?: string;
  to?: string;
  nationality?: string;
}

/** Stage chips expand to their statuses (spec 2.4); single statuses are added on top. */
export function effectiveStatuses(f: Pick<ReportFilters, "stages" | "statuses">) {
  return [...new Set([...f.stages.flatMap((s) => STAGE_BY_ID[s]?.statuses ?? []), ...f.statuses])];
}

export const isStageId = (s: string): s is StageId => STAGES.some((x) => x.id === s);

/**
 * The report filters positions by demand position (demand_position_ids), the UI by catalogue position:
 * expand each picked position to its slots on the demands in scope. `null` means the pick matches nothing.
 */
export function demandPositionIds(f: ReportFilters, demands: Demand[] | undefined): string[] | null {
  if (!f.positionIds.length) return [];
  if (!demands) return null;
  const ids = demands
    .filter((d) => (!f.demandIds.length || f.demandIds.includes(d.demand_id)) && (!f.companyId || d.company_id === f.companyId))
    .flatMap((d) => d.positions ?? [])
    .filter((p) => p.position_id && f.positionIds.includes(p.position_id))
    .map((p) => p.demand_position_id)
    .filter((x): x is string => Boolean(x));
  return ids.length ? ids : null;
}

export function reportBody(f: ReportFilters, dpIds: string[]): Omit<ApplicantReportRequest, "cursor" | "limit"> {
  const statuses = effectiveStatuses(f);
  return {
    company_id: f.companyId,
    demand_ids: f.demandIds.length ? f.demandIds : undefined,
    demand_position_ids: dpIds.length ? dpIds : undefined,
    statuses: statuses.length ? statuses : undefined,
    selection: f.selection,
    agency_id: f.agencyId,
    start_date: f.from,
    end_date: f.to,
  };
}

/**
 * The search body used to look up applicant email and nationality (the report returns neither).
 * Only applicant-level filters are passed so the lookup covers every report row; nationality, which the
 * report cannot filter on, narrows it, and rows outside the lookup are then dropped.
 */
export function lookupBody(f: ReportFilters): Omit<ApplicantSearchRequest, "cursor" | "limit"> {
  return { agency_id: f.agencyId, nationality: f.nationality };
}

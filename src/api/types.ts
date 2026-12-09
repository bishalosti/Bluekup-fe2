/**
 * API types derived from the backend SRS (sections 5 to 14).
 * Replace with generated types once the backend publishes its OpenAPI file (spec B19).
 */

export const ROLES = ["super_admin", "admin", "super_agency", "agency", "company"] as const;
export type Role = (typeof ROLES)[number];

export const APPLICANT_DEMAND_STATUSES = [
  "NEW",
  "PROFILE_CREATED",
  "DOCUMENTATION_COMPLETED",
  "COMMUNICATION",
  "OFFER_LETTER_RECEIVED",
  "VISA_PROCESSING",
  "VISA_APPROVED",
  "VISA_REJECTED",
  "SOL_DECLINED",
  "IGI_RECEIVED",
  "QVC_RECEIVED",
  "MOL_RECEIVED",
  "INVITATION_AND_CONTRACT_RECEIVED",
  "WORK_PERMIT_RECEIVED",
  "SE_NUMBER_AND_EMBASSY_DATE",
  "VISA_RECEIVED",
  "TICKET_ISSUED",
  "DEPLOYED",
  "IMMIGRATION_REJECTED",
  "PCC_RECEIVED",
  "PCC_EXPIRED",
  "PCC_ISSUED",
  "APPOINTMENT_MISSED",
  "NOT_DEPLOYED",
] as const;
export type ApplicantDemandStatus = (typeof APPLICANT_DEMAND_STATUSES)[number];

export const SELECTION_STATUSES = ["PROCESSING", "SELECTED", "REJECTED", "REVOKED"] as const;
export type SelectionStatus = (typeof SELECTION_STATUSES)[number];

export const PAYMENT_STATUSES = ["PAID", "UNPAID", "REFUND"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const TRC_STATUSES = ["PENDING", "APPLIED", "RECEIVED", "NOT_APPLICABLE"] as const;
export type TRCStatus = (typeof TRC_STATUSES)[number];

export const MARITAL_STATUSES = ["SINGLE", "MARRIED", "DIVORCED", "WIDOWED"] as const;
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];

export type PassportStatus = "COLLECTED" | "RELEASED";

export const EVENT_TYPES = ["FLIGHT", "INTERVIEW", "APPOINTMENT", "PCC_RECEIVED", "PCC_APOSTILLE"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const DEMAND_STATUSES = ["ACTIVE", "COMPLETED", "CANCELLED"] as const;
export type DemandStatus = (typeof DEMAND_STATUSES)[number];

export type Nationality = "NEPALESE" | "INDIAN" | "BANGLADESHI" | "SRILANKAN";

export type DocumentType = "offer_letter" | "police_clearance" | "medical_certificate";

/* ---------- Common ---------- */

export interface Pagination {
  next_cursor: string | null;
  has_more: boolean;
  limit: number;
}

export interface MessageResponse {
  message: string;
}

export interface CursorParams {
  cursor?: string | null;
  limit?: number;
}

/* ---------- Manpower (tenant) ---------- */

export interface Manpower {
  manpower_id: string;
  name?: string | null;
  address?: string | null;
  email?: string | null;
  phone?: string | null;
  description?: string | null;
  website?: string | null;
  country?: string | null;
  agencies?: unknown[];
  subscription_end_date?: string | null;
  subscription_type?: string | null;
}

export interface CvTemplateSummary {
  cv_id: string;
  cv_name: string;
  created_at: string;
}

export interface CvTemplate extends CvTemplateSummary {
  template_format: string;
}

/* ---------- Users ---------- */

export interface User {
  group: Role | string;
  email: string;
  phone: string;
  name: string;
  agency_id: string;
  company_id: string;
  status: "ACTIVE" | "INACTIVE";
}

export interface Dashboard {
  active_demands: number;
  cancelled_demands: number;
  completed_demands: number;
  total_applicants: number;
  total_agencies: number;
  total_demands: number;
  applicant_status_counts: Partial<Record<ApplicantDemandStatus, number>>;
}

/* ---------- Catalogs ---------- */

export interface Company {
  company_id: string;
  name?: string | null;
  address?: string | null;
  country?: string | null;
  email?: string | null;
  phone?: string | null;
  remarks?: string | null;
  website?: string | null;
  industry?: string | null;
}

export interface Agency {
  agency_id: string;
  name?: string | null;
  address?: string | null;
  email?: string | null;
  phone?: string | null;
  description?: string | null;
  website?: string | null;
  country?: string | null;
}

export interface Position {
  id: string;
  label: string;
}

export interface PositionListResponse {
  positions: Position[];
  demands_per_position: { position_id: string; count: number }[];
}

/* ---------- Applicants ---------- */

export interface ApplicantListItem {
  applicant_id: string;
  pp_number?: string | null;
  name?: string | null;
  created_date?: string | null;
  phone?: string | null;
  email?: string | null;
  nationality?: string | null;
  agency_id?: string | null;
  agency_name?: string | null;
  preferred_position?: string | null;
  preferred_country?: string | null;
  cancelled?: boolean;
}

export interface Education {
  school?: string | null;
  level?: string | null;
  year?: string | null;
}

export interface WorkExperience {
  company?: string | null;
  position?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  country?: string | null;
}

export interface PassportCollectionInfo {
  passport_collected_date?: string | null;
  passport_collected_by?: string | null;
  passport_released_date?: string | null;
  passport_released_by?: string | null;
  passport_status?: PassportStatus | null;
}

export interface ApplicantPersonal {
  pp_number: string;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  date_of_birth?: string | null;
  place_of_birth?: string | null;
  email?: string | null;
  pp_issue_date?: string | null;
  pp_expiration_date?: string | null;
  pp_place_of_issue?: string | null;
  pp_mrz_code?: string | null;
  pp_type?: string | null;
  pp_file_no?: string | null;
  trade?: string | null;
  address?: string | null;
  local_address?: string | null;
  link1?: string | null;
  link2?: string | null;
  phone_primary?: string | null;
  phone_secondary?: string | null;
  agency_id?: string | null;
  gender?: string | null;
  height?: string | null;
  weight?: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  spouse_name?: string | null;
  marital_status?: MaritalStatus | null;
  preferred_position?: string | null;
  preferred_country?: string | null;
  applicant_category?: string | null;
  nationality?: string | null;
  country_code?: string | null;
  sn_number?: string | null;
  se_number?: string | null;
  scanned_date?: string | null;
  scanned_by?: string | null;
  referenced_by?: string | null;
  agency_name?: string | null;
  cancelled?: boolean;
  cancelled_remarks?: string | null;
  remarks?: string | null;
  languages?: string[];
  educations?: Education[];
  work_experiences?: WorkExperience[];
  passport_collection_info?: PassportCollectionInfo | null;
}

/** Demand application fields (SRS 7.5). */
export interface DemandApplicationFields {
  status?: ApplicantDemandStatus;
  selection?: SelectionStatus;
  payment_status?: PaymentStatus;
  trc_status?: TRCStatus;
  remarks?: string | null;
  country?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  salary?: number | null;
  currency?: string | null;
  experience_home?: string | null;
  experience_gcp?: string | null;
  interview_date?: string | null;
  interview_results?: string | null;
  interview_grade?: string | null;
  appointment_date?: string | null;
  appointment_title?: string | null;
  appointment_number?: string | null;
  departure_date?: string | null;
  flight_date?: string | null;
  flight_number?: string | null;
  pcc_received_date?: string | null;
  pcc_apostille_date?: string | null;
  boarding_date?: string | null;
  lt_number?: string | null;
  sticker_number?: string | null;
}

export interface DemandApplicationWrite extends DemandApplicationFields {
  demand_id: string;
  position_id?: string;
  demand_position_id?: string;
}

export interface ApplicantDemand extends DemandApplicationFields {
  demand_id: string;
  demand_title?: string | null;
  position_id?: string | null;
  demand_position_id?: string | null;
  agency_name?: string | null;
}

export interface RelatedFileInfo {
  file_name: string;
  expiry_date?: string | null;
  document_name?: string | null;
  created_at?: string | null;
  file_size?: string | null;
}

export interface ApplicantDetail {
  applicant_id: string;
  personal: ApplicantPersonal;
  demands: ApplicantDemand[];
  related_files: string[];
  related_files_info: RelatedFileInfo[];
}

export interface ApplicantWrite {
  personal?: Partial<Omit<ApplicantPersonal, "passport_collection_info" | "agency_name" | "scanned_by" | "scanned_date">>;
  demands?: DemandApplicationWrite[];
}

export interface StatusHistoryEntry {
  status: string;
  selection?: string | null;
  remarks?: string | null;
  updated_by: string;
  updated_at: string;
}

export interface ApplicantSearchRequest extends CursorParams {
  search?: string;
  nationality?: string;
  status?: string[];
  position_id?: string[];
  demand_id?: string;
  company_id?: string;
  agency_id?: string;
}

export interface ApplicantSearchItem {
  applicant_id: string;
  pp_number?: string | null;
  phone?: string | null;
  email?: string | null;
  nationality?: string | null;
  name?: string | null;
  country?: string | null;
  position?: string | null;
  status?: string | null;
  demand_id?: string | null;
  demand_name?: string | null;
  demand_title?: string | null;
  company_id?: string | null;
  company_name?: string | null;
  agency_id?: string | null;
  agency_name?: string | null;
  payment_status?: string | null;
  trc_status?: string | null;
  cancelled?: boolean;
}

export interface ApplicantReportRequest extends CursorParams {
  demand_ids?: string[];
  demand_position_ids?: string[];
  statuses?: string[];
  selection?: string;
  agency_id?: string;
  company_id?: string;
  start_date?: string;
  end_date?: string;
}

export interface ApplicantReportItem {
  applicant_id: string;
  name?: string | null;
  pp_number?: string | null;
  position?: string | null;
  demand_name?: string | null;
  phone?: string | null;
  video_link?: string | null;
  video_link2?: string | null;
  date_of_birth?: string | null;
  age?: number | null;
  pp_issue_date?: string | null;
  pp_expiry_date?: string | null;
  pcc_issue_date?: string | null;
  pcc_expiry_date?: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  marital_status?: string | null;
  appointment_date?: string | null;
  offer_letter_received_date?: string | null;
  visa_received_date?: string | null;
  flight_date?: string | null;
  refer?: string | null;
  agency_name?: string | null;
}

export interface DocumentUploadResult {
  applicant_id: string;
  type: string;
  creation_date?: string | null;
  expiry_date?: string | null;
  verified: boolean;
  extracted_full_name: string;
  original_full_name: string;
  extracted_passport_number: string;
  original_passport_number: string;
  file_name: string;
  message?: string;
  ErrorMessage?: string;
}

export interface ScanResult {
  pp_number: string;
  given_name?: string | null;
  family_name?: string | null;
  nationality?: string | null;
  country_code?: string | null;
  sex?: string | null;
  date_of_birth?: string | null;
  place_of_birth?: string | null;
  pp_type?: string | null;
  pp_place_of_issue?: string | null;
  pp_date_of_issue?: string | null;
  pp_date_of_expiry?: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  spouse_name?: string | null;
  address?: string | null;
  local_address?: string | null;
}

/* ---------- Demands ---------- */

export interface DemandPosition {
  demand_position_id: string;
  position_id: string;
  position_label?: string | null;
  salary?: number | null;
  currency?: string | null;
  open_positions?: number | null;
  period_in_months?: number | null;
  gender?: string | null;
  min_age?: number | null;
  max_age?: number | null;
}

export interface Demand {
  demand_id: string;
  positions: DemandPosition[];
  description?: string | null;
  company_id?: string | null;
  received_date?: string | null;
  expired_date?: string | null;
  category?: string | null;
  country?: string | null;
  requirements?: string | null;
  work_ref_link?: string | null;
  working_hours?: number | null;
  status?: DemandStatus | null;
  benefits?: string | null;
  remarks?: string | null;
  email?: string | null;
  created_at?: string | null;
  title?: string | null;
  agencies: string[];
}

export interface DemandApplicantSummary {
  applicant_id: string;
  pp_number?: string | null;
  name?: string | null;
  demand_position_id?: string | null;
  status?: ApplicantDemandStatus | null;
  selection?: SelectionStatus | null;
  payment_status?: PaymentStatus | null;
  cancelled?: boolean;
}

export interface DemandDetail extends Demand {
  applicants: DemandApplicantSummary[];
}

export interface DemandListParams extends CursorParams {
  search?: string;
  country?: string;
  agency_id?: string;
  company_id?: string;
  status?: string[];
  position_id?: string[];
}

export interface EmailLog {
  email_sent_datetime: string;
  email_sent_by?: string | null;
}

/* ---------- Events ---------- */

export interface CalendarEvent {
  event_type: EventType;
  event_date: string;
  applicant_id: string;
  name?: string | null;
  demand_id?: string | null;
  company_id?: string | null;
  company_name?: string | null;
  position?: string | null;
  agency_id?: string | null;
}

export interface EventListParams extends CursorParams {
  date?: string;
  from_date?: string;
  to_date?: string;
  event_type?: EventType;
  company_id?: string;
  demand_id?: string;
}

/* ---------- Analytics ---------- */

export interface AgencyStatusCounts {
  agencies: {
    agency_id: string;
    agency_name?: string | null;
    status_counts: Partial<Record<ApplicantDemandStatus, number>>;
  }[];
}

export interface ApplicantsPerUser {
  agencies: {
    agency_id?: string | null;
    agency_name: string;
    total_count: number;
    users: { referenced_by?: string | null; count: number }[];
  }[];
}

/** A page of a cursor-paginated list, normalised by the API client. */
export interface CursorPage<T> {
  items: T[];
  pagination: Pagination;
}

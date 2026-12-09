import type {
  ApplicantDemandStatus,
  DemandStatus,
  EventType,
  PaymentStatus,
  SelectionStatus,
  TRCStatus,
} from "@/api/types";

/** Status tones, mapped to the status colour tokens in index.css. */
export type Tone = "grey" | "blue" | "violet" | "amber" | "green" | "red";

export type StageId = "intake" | "offer" | "visa" | "pcc" | "travel" | "deployed" | "exceptions";

export interface Stage {
  id: StageId;
  order: number;
  label: string;
  tone: Tone;
  statuses: ApplicantDemandStatus[];
}

/**
 * UI grouping of the 24 API statuses (spec 2.4).
 * Business to confirm the grouping (spec Q1).
 */
export const STAGES: Stage[] = [
  {
    id: "intake",
    order: 1,
    label: "Intake",
    tone: "grey",
    statuses: ["NEW", "PROFILE_CREATED", "DOCUMENTATION_COMPLETED", "COMMUNICATION"],
  },
  { id: "offer", order: 2, label: "Offer", tone: "blue", statuses: ["OFFER_LETTER_RECEIVED"] },
  {
    id: "visa",
    order: 3,
    label: "Visa and permits",
    tone: "violet",
    statuses: [
      "VISA_PROCESSING",
      "VISA_APPROVED",
      "IGI_RECEIVED",
      "QVC_RECEIVED",
      "MOL_RECEIVED",
      "INVITATION_AND_CONTRACT_RECEIVED",
      "WORK_PERMIT_RECEIVED",
      "SE_NUMBER_AND_EMBASSY_DATE",
      "VISA_RECEIVED",
    ],
  },
  { id: "pcc", order: 4, label: "PCC", tone: "blue", statuses: ["PCC_RECEIVED", "PCC_ISSUED"] },
  { id: "travel", order: 5, label: "Travel", tone: "amber", statuses: ["TICKET_ISSUED"] },
  { id: "deployed", order: 6, label: "Deployed", tone: "green", statuses: ["DEPLOYED"] },
  {
    id: "exceptions",
    order: 7,
    label: "Exceptions",
    tone: "red",
    statuses: [
      "VISA_REJECTED",
      "SOL_DECLINED",
      "IMMIGRATION_REJECTED",
      "PCC_EXPIRED",
      "APPOINTMENT_MISSED",
      "NOT_DEPLOYED",
    ],
  },
];

const STAGE_BY_STATUS = new Map<string, Stage>();
for (const stage of STAGES) for (const s of stage.statuses) STAGE_BY_STATUS.set(s, stage);

export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s])) as Record<StageId, Stage>;

export function stageOf(status?: string | null): Stage | undefined {
  return status ? STAGE_BY_STATUS.get(status) : undefined;
}

/** Human labels for API statuses. Abbreviations kept upper case. */
export const STATUS_LABELS: Record<ApplicantDemandStatus, string> = {
  NEW: "New",
  PROFILE_CREATED: "Profile created",
  DOCUMENTATION_COMPLETED: "Documentation completed",
  COMMUNICATION: "Communication",
  OFFER_LETTER_RECEIVED: "Offer letter received",
  VISA_PROCESSING: "Visa processing",
  VISA_APPROVED: "Visa approved",
  VISA_REJECTED: "Visa rejected",
  SOL_DECLINED: "SOL declined",
  IGI_RECEIVED: "IGI received",
  QVC_RECEIVED: "QVC received",
  MOL_RECEIVED: "MOL received",
  INVITATION_AND_CONTRACT_RECEIVED: "Invitation and contract received",
  WORK_PERMIT_RECEIVED: "Work permit received",
  SE_NUMBER_AND_EMBASSY_DATE: "SE number and embassy date",
  VISA_RECEIVED: "Visa received",
  TICKET_ISSUED: "Ticket issued",
  DEPLOYED: "Deployed",
  IMMIGRATION_REJECTED: "Immigration rejected",
  PCC_RECEIVED: "PCC received",
  PCC_EXPIRED: "PCC expired",
  PCC_ISSUED: "PCC issued",
  APPOINTMENT_MISSED: "Appointment missed",
  NOT_DEPLOYED: "Not deployed",
};

export const SELECTION_META: Record<SelectionStatus, { label: string; tone: Tone; strike?: boolean }> = {
  PROCESSING: { label: "Processing", tone: "amber" },
  SELECTED: { label: "Selected", tone: "green" },
  REJECTED: { label: "Rejected", tone: "red" },
  REVOKED: { label: "Revoked", tone: "grey", strike: true },
};

export const PAYMENT_META: Record<PaymentStatus, { label: string; tone: Tone }> = {
  PAID: { label: "Paid", tone: "green" },
  UNPAID: { label: "Unpaid", tone: "amber" },
  REFUND: { label: "Refund", tone: "grey" },
};

export const TRC_META: Record<TRCStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "TRC pending", tone: "amber" },
  APPLIED: { label: "TRC applied", tone: "blue" },
  RECEIVED: { label: "TRC received", tone: "green" },
  NOT_APPLICABLE: { label: "TRC n/a", tone: "grey" },
};

export const DEMAND_STATUS_META: Record<DemandStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: "Active", tone: "blue" },
  COMPLETED: { label: "Completed", tone: "green" },
  CANCELLED: { label: "Cancelled", tone: "grey" },
};

export const EVENT_TYPE_META: Record<EventType, { label: string; tone: Tone }> = {
  FLIGHT: { label: "Flight", tone: "green" },
  INTERVIEW: { label: "Interview", tone: "blue" },
  APPOINTMENT: { label: "Appointment", tone: "violet" },
  PCC_RECEIVED: { label: "PCC received", tone: "amber" },
  PCC_APOSTILLE: { label: "PCC apostille", tone: "amber" },
};

export const NATIONALITY_LABELS: Record<string, { label: string; flag: string; iso: string }> = {
  NEPALESE: { label: "Nepali", flag: "🇳🇵", iso: "NP" },
  INDIAN: { label: "Indian", flag: "🇮🇳", iso: "IN" },
  BANGLADESHI: { label: "Bangladeshi", flag: "🇧🇩", iso: "BD" },
  SRILANKAN: { label: "Sri Lankan", flag: "🇱🇰", iso: "LK" },
};

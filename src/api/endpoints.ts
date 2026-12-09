import { api, uploadWithProgress } from "./client";
import type * as T from "./types";

/**
 * One function per SRS endpoint. Pages call these through TanStack Query hooks, never directly.
 * List endpoints with cursors are normalised to CursorPage<T>.
 */

const page = <K extends string, I>(res: Record<K, I[]> & { pagination: T.Pagination }, key: K): T.CursorPage<I> => ({
  items: res[key] ?? [],
  pagination: res.pagination ?? { next_cursor: null, has_more: false, limit: 0 },
});

const id = encodeURIComponent;

/* ---------- Users ---------- */
export const users = {
  me: () => api.get<T.User>("/users/me"),
  updateMe: (body: { name?: string; phone?: string }) => api.patch<T.MessageResponse>("/users/me", body),
  dashboard: () => api.get<T.Dashboard>("/users/me/dashboard"),
  list: () => api.get<T.User[]>("/users"),
  create: (body: { email: string; group: string; name?: string; phone_number?: string; agency_id?: string; company_id?: string }) =>
    api.post<T.MessageResponse>("/users", body),
  update: (email: string, body: { group?: string; name?: string; phone?: string }) =>
    api.patch<T.MessageResponse>(`/users/${id(email)}`, body),
  disable: (email: string) => api.delete<T.MessageResponse>("/users", { query: { user_email: email } }),
};

/* ---------- Manpower (tenant) ---------- */
export const manpowers = {
  list: () => api.get<{ manpowers: T.Manpower[] }>("/manpowers").then((r) => r.manpowers ?? []),
  get: (manpowerId: string) => api.get<T.Manpower>(`/manpowers/${id(manpowerId)}`),
  create: (body: Partial<T.Manpower>) => api.post<{ manpower_id: string }>("/manpowers", body),
  update: (manpowerId: string, body: Partial<T.Manpower>) => api.patch<T.MessageResponse>(`/manpowers/${id(manpowerId)}`, body),
  remove: (manpowerId: string) => api.delete<T.MessageResponse>(`/manpowers/${id(manpowerId)}`),
  subscription: (manpowerId: string, body: { days_extension?: number; cancel_subscription?: boolean }) =>
    api.patch<T.MessageResponse>(`/manpowers/${id(manpowerId)}/subscriptions`, body),
  cvTemplates: (manpowerId: string) =>
    api
      .get<{ cv_templates: T.CvTemplateSummary[] }>(`/manpowers/${id(manpowerId)}/cv-templates`)
      .then((r) => r.cv_templates ?? []),
  cvTemplate: (manpowerId: string, cvId: string) => api.get<T.CvTemplate>(`/manpowers/${id(manpowerId)}/cv-templates/${id(cvId)}`),
  createCvTemplate: (manpowerId: string, body: { cv_name: string; template_format: string }) =>
    api.post<{ cv_id: string; cv_name: string }>(`/manpowers/${id(manpowerId)}/cv-templates`, body),
  deleteCvTemplate: (manpowerId: string, cvId: string) =>
    api.delete<T.MessageResponse>(`/manpowers/${id(manpowerId)}/cv-templates/${id(cvId)}`),
};

/* ---------- Reference catalogs ---------- */
export const nationalities = {
  list: () => api.get<{ nationalities: string[] }>("/nationalities").then((r) => r.nationalities ?? []),
};

export const companies = {
  list: () => api.get<{ companies: T.Company[] }>("/companies").then((r) => r.companies ?? []),
  get: (companyId: string) => api.get<T.Company>(`/companies/${id(companyId)}`),
  create: (body: Omit<T.Company, "company_id">) => api.post<{ company_id: string }>("/companies", body),
  update: (companyId: string, body: Partial<T.Company>) => api.patch<T.MessageResponse>(`/companies/${id(companyId)}`, body),
  remove: (companyId: string) => api.delete<T.MessageResponse>(`/companies/${id(companyId)}`),
};

export const agencies = {
  list: () => api.get<{ agencies: T.Agency[] }>("/agencies").then((r) => r.agencies ?? []),
  get: (agencyId: string) => api.get<T.Agency>(`/agencies/${id(agencyId)}`),
  create: (body: Omit<T.Agency, "agency_id">) => api.post<{ agency_id: string }>("/agencies", body),
  update: (agencyId: string, body: Partial<T.Agency>) => api.patch<T.MessageResponse>(`/agencies/${id(agencyId)}`, body),
  remove: (agencyId: string) => api.delete<T.MessageResponse>(`/agencies/${id(agencyId)}`),
};

export const positions = {
  list: () => api.get<T.PositionListResponse>("/positions"),
  create: (labels: string[]) => api.post<T.PositionListResponse>("/positions", { positions: labels }),
  rename: (positionId: string, label: string) => api.patch<T.MessageResponse>(`/positions/${id(positionId)}`, { label }),
  remove: (positionId: string) => api.delete<T.MessageResponse>("/positions", { query: { id: positionId } }),
};

/* ---------- Applicants ---------- */
export const applicants = {
  list: (params: { search?: string; agency_id?: string } & T.CursorParams) =>
    api.get<{ applicants: T.ApplicantListItem[]; pagination: T.Pagination }>("/applicants", { query: { ...params } }).then((r) => page(r, "applicants")),
  get: (applicantId: string) => api.get<T.ApplicantDetail>(`/applicants/${id(applicantId)}`),
  create: (body: T.ApplicantWrite) => api.post<{ applicant_id: string }>("/applicants", body),
  update: (applicantId: string, body: T.ApplicantWrite) => api.patch<T.MessageResponse>(`/applicants/${id(applicantId)}`, body),
  remove: (applicantId: string) => api.delete<T.MessageResponse>(`/applicants/${id(applicantId)}`),
  removeFile: (applicantId: string, fileId: string) =>
    api.delete<T.MessageResponse>(`/applicants/${id(applicantId)}/files/${id(fileId)}`),
  search: (body: T.ApplicantSearchRequest) =>
    api.post<{ applicants: T.ApplicantSearchItem[]; pagination: T.Pagination }>("/applicants/searches", body).then((r) => page(r, "applicants")),
  report: (body: T.ApplicantReportRequest) =>
    api.post<{ applicants: T.ApplicantReportItem[]; pagination: T.Pagination }>("/applicants/report", body).then((r) => page(r, "applicants")),
  statusHistory: (applicantId: string, demandId: string) =>
    api.get<T.StatusHistoryEntry[]>(`/applicants/${id(applicantId)}/demands/${id(demandId)}/status-history`),
  updateStatus: (applicantId: string, demandId: string, body: { status?: string; selection?: string; remarks?: string }) =>
    api.patch<T.MessageResponse>(`/applicants/${id(applicantId)}/demands/${id(demandId)}/status-history`, body),
  updateApplication: (applicantId: string, demandId: string, body: Partial<T.DemandApplicationFields>) =>
    api.patch<T.MessageResponse>(`/applicants/${id(applicantId)}/demands/${id(demandId)}`, body),
  updatePayment: (applicantId: string, demandId: string, payment_status: T.PaymentStatus) =>
    api.patch<T.MessageResponse>(`/applicants/${id(applicantId)}/demands/${id(demandId)}/payment-status`, { payment_status }),
  updateCustody: (applicantId: string, body: { status: "collected" | "released"; collected_by?: string; released_by?: string }) =>
    api.patch<T.MessageResponse>(`/applicants/${id(applicantId)}/document-custody`, body),
  documents: (applicantId: string) => api.get<unknown[]>(`/applicants/${id(applicantId)}/documents`),
  uploadDocument: (applicantId: string, type: T.DocumentType, file: Blob, onProgress?: (pct: number) => void) =>
    uploadWithProgress<T.DocumentUploadResult>(`/applicants/${id(applicantId)}/documents`, file, { query: { type }, onProgress }),
  cv: (applicantId: string, cvId: string) =>
    api.get<string>(`/applicants/${id(applicantId)}/cv`, { query: { cv_id: cvId }, responseType: "text" }),
  scan: (file: Blob, params: { sides?: "front" | "back" | "single"; pp_number?: string }, onProgress?: (pct: number) => void) =>
    uploadWithProgress<T.ScanResult>("/scan", file, { query: { ...params }, onProgress }),
};

/* ---------- Demands ---------- */
export const demands = {
  list: (params: T.DemandListParams) =>
    api.get<{ demands: T.Demand[]; pagination: T.Pagination }>("/demands", { query: { ...params } }).then((r) => page(r, "demands")),
  get: (demandId: string) => api.get<T.DemandDetail>(`/demands/${id(demandId)}`),
  create: (body: Omit<Partial<T.Demand>, "positions" | "demand_id"> & { company_id: string }) =>
    api.post<{ demand_id: string; positions: T.DemandPosition[] }>("/demands", body),
  update: (
    demandId: string,
    body: Omit<Partial<T.Demand>, "positions" | "demand_id"> & {
      applicants?: { applicant_id: string; position_id?: string; demand_position_id?: string }[];
    },
  ) => api.patch<T.MessageResponse>(`/demands/${id(demandId)}`, body),
  remove: (demandId: string, applicantId?: string) =>
    api.delete<T.MessageResponse>(`/demands/${id(demandId)}`, { query: { applicant_id: applicantId } }),
  positions: (demandId: string) =>
    api.get<{ positions: T.DemandPosition[] }>(`/demands/${id(demandId)}/positions`).then((r) => r.positions ?? []),
  addPosition: (demandId: string, body: Omit<T.DemandPosition, "demand_position_id" | "position_label">) =>
    api.post<T.DemandPosition>(`/demands/${id(demandId)}/positions`, body),
  updatePosition: (demandId: string, dpId: string, body: Partial<T.DemandPosition>) =>
    api.patch<T.DemandPosition>(`/demands/${id(demandId)}/positions/${id(dpId)}`, body),
  removePosition: (demandId: string, dpId: string) =>
    api.delete<T.MessageResponse>(`/demands/${id(demandId)}/positions/${id(dpId)}`),
  emailLogs: (demandId: string) => api.get<T.EmailLog[]>(`/demand/${id(demandId)}/email-logs`),
  sendEmail: (demandId: string) => api.post<T.MessageResponse>("/emails", undefined, { query: { demand_id: demandId } }),
};

/* ---------- Events and analytics ---------- */
export const events = {
  list: (params: T.EventListParams) =>
    api.get<{ events: T.CalendarEvent[]; pagination: T.Pagination }>("/events", { query: { ...params } }).then((r) => page(r, "events")),
};

export const analytics = {
  agencyStatusCounts: () => api.get<T.AgencyStatusCounts>("/analytics/agency-status-counts"),
  applicantsPerUser: () => api.get<T.ApplicantsPerUser>("/analytics/applicants-per-user"),
};

/* ---------- Files ---------- */
export const files = {
  uploadLink: (applicantId: string, fileName: string, documentName: string, expiryDate?: string) =>
    api.get<{ url: string; fields?: Record<string, string> }>("/file-transfer-links", {
      query: { ops: "upload", applicant_id: applicantId, file_name: fileName, document_name: documentName, expiry_date: expiryDate },
    }),
  downloadLink: (applicantId: string, fileName: string) =>
    api.get<{ url: string; fields?: Record<string, string> }>("/file-transfer-links", {
      query: { ops: "download", applicant_id: applicantId, file_name: fileName },
    }),
};

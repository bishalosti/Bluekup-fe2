import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import type {
  ApplicantDemand,
  ApplicantDetail,
  ApplicantDemandStatus,
  ApplicantWrite,
  DemandApplicantSummary,
  DemandApplicationFields,
  DemandDetail,
  DocumentType,
  PaymentStatus,
  SelectionStatus,
} from "@/api/types";
import { useOptimisticMutation } from "@/lib/optimistic";
import { PAYMENT_META, SELECTION_META, STATUS_LABELS } from "@/lib/status";

/**
 * Applicant mutations. Status, selection, payment and custody are optimistic with Undo (spec 4.1).
 * Each invalidates only the keys it affects.
 */

export const patchDemand = (applicantId: string, demandId: string, patch: Partial<ApplicantDemand>) => ({
  queryKey: keys.applicant(applicantId),
  update: (old: unknown) => {
    const a = old as ApplicantDetail;
    return { ...a, demands: a.demands.map((d) => (d.demand_id === demandId ? { ...d, ...patch } : d)) };
  },
});

/** Same change on the demand page's applicant list, so the board and table move at once. */
export const patchDemandDetail = (demandId: string, applicantId: string, patch: Partial<DemandApplicantSummary>) => ({
  queryKey: keys.demand(demandId),
  update: (old: unknown) => {
    const d = old as DemandDetail;
    return { ...d, applicants: d.applicants.map((a) => (a.applicant_id === applicantId ? { ...a, ...patch } : a)) };
  },
});

const afterApplicationChange = (applicantId: string, demandId: string) => [
  keys.applicant(applicantId),
  keys.applicantHistory(applicantId, demandId),
  keys.demand(demandId),
  keys.applicantsAll(),
  keys.dashboard(),
];

export interface StatusVars {
  applicantId: string;
  demandId: string;
  status: ApplicantDemandStatus;
  remarks?: string;
  previous?: ApplicantDemandStatus;
}

export function useUpdateStatus() {
  return useOptimisticMutation<StatusVars>({
    mutationFn: (v) => ep.applicants.updateStatus(v.applicantId, v.demandId, { status: v.status, remarks: v.remarks || undefined }),
    patches: (v) => [patchDemand(v.applicantId, v.demandId, { status: v.status }), patchDemandDetail(v.demandId, v.applicantId, { status: v.status })],
    invalidate: (v) => afterApplicationChange(v.applicantId, v.demandId),
    message: (v) => `Status set to ${STATUS_LABELS[v.status]}`,
    undo: (v) =>
      v.previous && v.previous !== v.status
        ? { applicantId: v.applicantId, demandId: v.demandId, status: v.previous, remarks: "Undo", previous: v.status }
        : undefined,
  });
}

export interface SelectionVars {
  applicantId: string;
  demandId: string;
  selection: SelectionStatus;
  previous?: SelectionStatus | null;
}

export function useUpdateSelection() {
  return useOptimisticMutation<SelectionVars>({
    // Selection only, so the same call is valid for Company (SRS 7.10).
    mutationFn: (v) => ep.applicants.updateStatus(v.applicantId, v.demandId, { selection: v.selection }),
    patches: (v) => [patchDemand(v.applicantId, v.demandId, { selection: v.selection }), patchDemandDetail(v.demandId, v.applicantId, { selection: v.selection })],
    invalidate: (v) => afterApplicationChange(v.applicantId, v.demandId),
    message: (v) => `Selection set to ${SELECTION_META[v.selection].label}`,
    undo: (v) =>
      v.previous && v.previous !== v.selection
        ? { applicantId: v.applicantId, demandId: v.demandId, selection: v.previous, previous: v.selection }
        : undefined,
  });
}

export interface PaymentVars {
  applicantId: string;
  demandId: string;
  payment: PaymentStatus;
  previous?: PaymentStatus | null;
}

export function useUpdatePayment() {
  return useOptimisticMutation<PaymentVars>({
    mutationFn: (v) => ep.applicants.updatePayment(v.applicantId, v.demandId, v.payment),
    patches: (v) => [patchDemand(v.applicantId, v.demandId, { payment_status: v.payment }), patchDemandDetail(v.demandId, v.applicantId, { payment_status: v.payment })],
    invalidate: (v) => afterApplicationChange(v.applicantId, v.demandId),
    message: (v) => `Payment set to ${PAYMENT_META[v.payment].label}`,
    undo: (v) =>
      v.previous && v.previous !== v.payment ? { applicantId: v.applicantId, demandId: v.demandId, payment: v.previous, previous: v.payment } : undefined,
  });
}

export interface CustodyVars {
  applicantId: string;
  action: "collected" | "released";
  by: string;
  previous?: "collected" | "released";
}

export function useUpdateCustody() {
  return useOptimisticMutation<CustodyVars>({
    mutationFn: (v) =>
      ep.applicants.updateCustody(v.applicantId, v.action === "collected" ? { status: "collected", collected_by: v.by } : { status: "released", released_by: v.by }),
    patches: (v) => [
      {
        queryKey: keys.applicant(v.applicantId),
        update: (old: unknown) => {
          const a = old as ApplicantDetail;
          const today = new Date().toISOString().slice(0, 10);
          const info = { ...(a.personal.passport_collection_info ?? {}) };
          if (v.action === "collected") Object.assign(info, { passport_status: "COLLECTED", passport_collected_date: today, passport_collected_by: v.by });
          else Object.assign(info, { passport_status: "RELEASED", passport_released_date: today, passport_released_by: v.by });
          return { ...a, personal: { ...a.personal, passport_collection_info: info } };
        },
      },
    ],
    invalidate: (v) => [keys.applicant(v.applicantId)],
    message: (v) => (v.action === "collected" ? "Passport marked as collected" : "Passport marked as released"),
    undo: (v) => (v.previous && v.previous !== v.action ? { ...v, action: v.previous, previous: v.action } : undefined),
  });
}

/** Partial personal update (Overview card edits, education and experience). */
export function useUpdateApplicant(applicantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ApplicantWrite) => ep.applicants.update(applicantId, body),
    meta: { silentError: true }, // forms show errors inline
    onSuccess: (_d, body) => {
      if (body.personal) {
        qc.setQueryData<ApplicantDetail>(keys.applicant(applicantId), (old) =>
          old ? { ...old, personal: { ...old.personal, ...body.personal } as ApplicantDetail["personal"] } : old,
        );
      }
      void qc.invalidateQueries({ queryKey: keys.applicant(applicantId) });
      void qc.invalidateQueries({ queryKey: keys.applicantsAll() });
    },
  });
}

/** Edit any demand application fields (dates, LT, sticker, interview…). */
export function useUpdateApplication(applicantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { demandId: string; fields: Partial<DemandApplicationFields> }) => ep.applicants.updateApplication(applicantId, v.demandId, v.fields),
    meta: { silentError: true },
    onSuccess: (_d, v) => {
      qc.setQueryData<ApplicantDetail>(keys.applicant(applicantId), (old) =>
        old ? { ...old, demands: old.demands.map((d) => (d.demand_id === v.demandId ? { ...d, ...v.fields } : d)) } : old,
      );
      afterApplicationChange(applicantId, v.demandId).forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
      void qc.invalidateQueries({ queryKey: keys.eventsAll() });
    },
  });
}

/**
 * Add applicants to a demand with PATCH /demands/{id} `applicants`, the one call allowed for
 * Admin, Super Agency and Agency (SRS 8.4). Always sends demand_position_id.
 */
export function useAddToDemand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { demandId: string; demandTitle?: string | null; items: { applicant_id: string; demand_position_id: string }[] }) =>
      ep.demands.update(v.demandId, { applicants: v.items }),
    meta: { silentError: true },
    onSuccess: (_d, v) => {
      toast.success(
        v.items.length === 1 ? `Added to ${v.demandTitle || "demand"}` : `${v.items.length} applicants added to ${v.demandTitle || "demand"}`,
      );
      v.items.forEach((i) => void qc.invalidateQueries({ queryKey: keys.applicant(i.applicant_id) }));
      void qc.invalidateQueries({ queryKey: keys.demand(v.demandId) });
      void qc.invalidateQueries({ queryKey: keys.applicantsAll() });
      void qc.invalidateQueries({ queryKey: keys.dashboard() });
    },
  });
}

export function useDeleteApplicants() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const failed: string[] = [];
      for (const id of ids) {
        try {
          await ep.applicants.remove(id);
        } catch {
          failed.push(id);
        }
      }
      if (failed.length === ids.length) throw new Error(ids.length === 1 ? "Could not delete the applicant." : "Could not delete the applicants.");
      return { deleted: ids.length - failed.length, failed };
    },
    onSuccess: (res, ids) => {
      ids.forEach((id) => qc.removeQueries({ queryKey: keys.applicant(id) }));
      void qc.invalidateQueries({ queryKey: keys.applicantsAll() });
      void qc.invalidateQueries({ queryKey: keys.dashboard() });
      if (res.failed.length) toast.warning(`${res.deleted} deleted, ${res.failed.length} could not be deleted.`);
      else toast.success(res.deleted === 1 ? "Applicant deleted" : `${res.deleted} applicants deleted`);
    },
  });
}

export function useUploadDocument(applicantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { type: DocumentType; file: File; onProgress?: (p: number) => void }) => ep.applicants.uploadDocument(applicantId, v.type, v.file, v.onProgress),
    meta: { silentError: true }, // verification result is shown inline (spec 8)
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.applicant(applicantId) });
      void qc.invalidateQueries({ queryKey: keys.applicantDocuments(applicantId) });
    },
  });
}

export function useDeleteFile(applicantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) => ep.applicants.removeFile(applicantId, fileId),
    onSuccess: () => {
      toast.success("File deleted");
      void qc.invalidateQueries({ queryKey: keys.applicant(applicantId) });
      void qc.invalidateQueries({ queryKey: keys.applicantDocuments(applicantId) });
    },
  });
}

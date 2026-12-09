import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isApiError } from "@/api/client";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import type { ApplicantDemandStatus, Demand, DemandDetail, DemandPosition, PaymentStatus, SelectionStatus } from "@/api/types";
import { undoToast } from "@/components/shared/UndoToast";
import { PAYMENT_META, SELECTION_META, STATUS_LABELS } from "@/lib/status";

export type DemandFields = Omit<Partial<Demand>, "positions" | "demand_id" | "agencies" | "created_at"> & { agencies?: string[] };
export type PositionInput = Omit<DemandPosition, "demand_position_id" | "position_label"> & { demand_position_id?: string };

/** One step of the save, shown as a single save with progress (spec 6.7, F2). */
export interface SaveStep {
  id: string;
  label: string;
  state: "pending" | "running" | "done" | "failed";
  error?: string;
}

const POSITION_FIELDS = ["position_id", "salary", "currency", "open_positions", "period_in_months", "gender", "min_age", "max_age"] as const;

function positionBody(p: PositionInput) {
  return Object.fromEntries(POSITION_FIELDS.map((k) => [k, p[k] ?? null]).filter(([, v]) => v !== null && v !== "")) as Omit<
    DemandPosition,
    "demand_position_id" | "position_label"
  >;
}

function positionChanged(before: DemandPosition, after: PositionInput) {
  const changed: Partial<DemandPosition> = {};
  for (const k of POSITION_FIELDS) {
    const a = before[k] ?? null;
    const b = after[k] ?? null;
    if (String(a ?? "") !== String(b ?? "")) (changed as Record<string, unknown>)[k] = b;
  }
  return changed;
}

/**
 * Create or update a demand and its positions.
 * Create: POST /demands, then POST /demands/{id}/positions per row.
 * Edit: PATCH changed fields, then DELETE, PATCH and POST per position row (diff).
 * Steps run one after another; a failed step stops nothing else, and the caller can retry only failed rows.
 */
export function useSaveDemand() {
  const qc = useQueryClient();

  return async function save(args: {
    demandId?: string;
    fields: DemandFields;
    /** Previous values, for the diff on edit. */
    before?: Demand;
    positions: PositionInput[] | null;
    labelOf: (p: PositionInput) => string;
    onSteps: (steps: SaveStep[]) => void;
    /** Called as soon as the demand or a new position exists, so a retry never creates it twice. */
    onCreated?: (e: { demandId: string } | { index: number; demandPositionId: string }) => void;
  }): Promise<{ demandId: string | null; ok: boolean }> {
    const { fields, before, positions, labelOf, onSteps, onCreated } = args;
    let demandId = args.demandId ?? null;

    type Job = SaveStep & { run: () => Promise<unknown> };
    const jobs: Job[] = [];

    if (!demandId) {
      jobs.push({
        id: "demand",
        label: "Create demand",
        state: "pending",
        run: async () => {
          const res = await ep.demands.create(fields as DemandFields & { company_id: string });
          demandId = res.demand_id;
          onCreated?.({ demandId: res.demand_id });
        },
      });
    } else {
      const changed = before ? diffFields(before, fields) : fields;
      if (Object.keys(changed).length)
        jobs.push({ id: "demand", label: "Save demand details", state: "pending", run: () => ep.demands.update(demandId!, changed) });
    }

    if (positions) {
      const existing = before?.positions ?? [];
      const keep = new Set(positions.map((p) => p.demand_position_id).filter(Boolean));
      for (const old of existing) {
        if (!keep.has(old.demand_position_id))
          jobs.push({
            id: `del-${old.demand_position_id}`,
            label: `Remove ${old.position_label || "position"}`,
            state: "pending",
            run: () => ep.demands.removePosition(demandId!, old.demand_position_id),
          });
      }
      positions.forEach((p, i) => {
        const old = p.demand_position_id ? existing.find((e) => e.demand_position_id === p.demand_position_id) : undefined;
        if (old) {
          const diff = positionChanged(old, p);
          if (Object.keys(diff).length)
            jobs.push({ id: `upd-${old.demand_position_id}`, label: `Update ${labelOf(p)}`, state: "pending", run: () => ep.demands.updatePosition(demandId!, old.demand_position_id, diff) });
        } else {
          jobs.push({ id: `add-${i}`, label: `Add ${labelOf(p)}${p.open_positions ? ` × ${p.open_positions}` : ""}`, state: "pending", run: async () => {
            const created = await ep.demands.addPosition(demandId!, positionBody(p));
            onCreated?.({ index: i, demandPositionId: created.demand_position_id });
          } });
        }
      });
    }

    const steps = (): SaveStep[] => jobs.map(({ id, label, state, error }) => ({ id, label, state, error }));
    onSteps(steps());

    let ok = true;
    for (const job of jobs) {
      // Nothing can follow a failed create.
      if (!demandId && job.id !== "demand") {
        job.state = "failed";
        job.error = "Skipped";
        continue;
      }
      job.state = "running";
      onSteps(steps());
      try {
        await job.run();
        job.state = "done";
      } catch (e) {
        ok = false;
        job.state = "failed";
        job.error = isApiError(e) ? e.message : "Failed";
      }
      onSteps(steps());
    }

    void qc.invalidateQueries({ queryKey: keys.demandsAll() });
    if (demandId) void qc.invalidateQueries({ queryKey: keys.demand(demandId) });
    void qc.invalidateQueries({ queryKey: keys.dashboard() });
    return { demandId, ok };
  };
}

function diffFields(before: Demand, after: DemandFields) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(after)) {
    const b = (before as unknown as Record<string, unknown>)[k];
    if (Array.isArray(v) || Array.isArray(b)) {
      const x = [...((b as string[]) ?? [])].sort().join(",");
      const y = [...((v as string[]) ?? [])].sort().join(",");
      if (x !== y) out[k] = v ?? [];
    } else if (String(b ?? "") !== String(v ?? "")) out[k] = v === "" ? null : v;
  }
  return out as DemandFields;
}

/** Partial demand update for inline section edits (Details tab). Not allowed for Super Agency (F8). */
export function useUpdateDemand(demandId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fields: DemandFields) => ep.demands.update(demandId, fields),
    meta: { silentError: true },
    onSuccess: () => {
      toast.success("Demand updated");
      void qc.invalidateQueries({ queryKey: keys.demand(demandId) });
      void qc.invalidateQueries({ queryKey: keys.demandsAll() });
    },
  });
}

/** Cancel = PATCH status CANCELLED, with Undo back to the previous status. */
export function useSetDemandStatus() {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (v: { demandId: string; status: NonNullable<Demand["status"]>; previous?: Demand["status"]; silent?: boolean }) =>
      ep.demands.update(v.demandId, { status: v.status }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: keys.demand(v.demandId) });
      const snap = qc.getQueryData<DemandDetail>(keys.demand(v.demandId));
      if (snap) qc.setQueryData(keys.demand(v.demandId), { ...snap, status: v.status });
      return { snap };
    },
    onError: (_e, v, ctx) => ctx?.snap && qc.setQueryData(keys.demand(v.demandId), ctx.snap),
    onSuccess: (_d, v) => {
      if (v.silent) return;
      const msg = v.status === "CANCELLED" ? "Demand cancelled" : v.status === "COMPLETED" ? "Demand marked completed" : "Demand reopened";
      undoToast(msg, v.previous && v.previous !== v.status ? () => m.mutate({ demandId: v.demandId, status: v.previous!, silent: false }) : undefined);
    },
    onSettled: (_d, _e, v) => {
      void qc.invalidateQueries({ queryKey: keys.demand(v.demandId) });
      void qc.invalidateQueries({ queryKey: keys.demandsAll() });
      void qc.invalidateQueries({ queryKey: keys.dashboard() });
    },
  });
  return m;
}

export function useDeleteDemand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { demandId: string; title?: string | null }) => ep.demands.remove(v.demandId),
    onSuccess: (_d, v) => {
      toast.success(`${v.title || "Demand"} deleted`);
      qc.removeQueries({ queryKey: keys.demand(v.demandId) });
      void qc.invalidateQueries({ queryKey: keys.demandsAll() });
      void qc.invalidateQueries({ queryKey: keys.dashboard() });
    },
  });
}

/** POST /emails?demand_id: emails the applicants CSV to the demand's recipient (SRS 14.1). Admin only. */
export function useSendDemandEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (demandId: string) => ep.demands.sendEmail(demandId),
    onSuccess: (_d, demandId) => {
      toast.success("CSV email sent");
      void qc.invalidateQueries({ queryKey: keys.demandEmailLogs(demandId) });
    },
  });
}

/* ---------- Bulk application changes (Applicants tab) ---------- */

export type BulkChange =
  | { kind: "status"; value: ApplicantDemandStatus; remarks?: string }
  | { kind: "selection"; value: SelectionStatus }
  | { kind: "payment"; value: PaymentStatus };

type Prev = { applicantId: string; status?: string | null; selection?: string | null; payment?: string | null };

/**
 * Apply one change to many applicants on a demand. Optimistic on the demand cache, one toast with Undo
 * that restores each applicant's previous value. Uses the same endpoints as single changes.
 */
export function useBulkApplicationChange(demandId: string) {
  const qc = useQueryClient();

  const call = (applicantId: string, c: BulkChange) =>
    c.kind === "status"
      ? ep.applicants.updateStatus(applicantId, demandId, { status: c.value, remarks: c.remarks || undefined })
      : c.kind === "selection"
        ? ep.applicants.updateStatus(applicantId, demandId, { selection: c.value })
        : ep.applicants.updatePayment(applicantId, demandId, c.value);

  const field = (c: BulkChange) => (c.kind === "payment" ? "payment_status" : c.kind);

  const m = useMutation({
    mutationFn: async (v: { ids: string[]; change: BulkChange; restore?: Prev[] }) => {
      const results = await Promise.allSettled(
        v.restore
          ? v.restore.map((p) => {
              const value = v.change.kind === "status" ? p.status : v.change.kind === "selection" ? p.selection : p.payment;
              return value ? call(p.applicantId, { ...v.change, value } as BulkChange) : Promise.resolve();
            })
          : v.ids.map((id) => call(id, v.change)),
      );
      const failed = results.filter((r) => r.status === "rejected").length;
      if (failed === results.length) throw (results[0] as PromiseRejectedResult).reason;
      return { failed, total: results.length };
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: keys.demand(demandId) });
      const snap = qc.getQueryData<DemandDetail>(keys.demand(demandId));
      if (snap) {
        const prev: Prev[] = snap.applicants
          .filter((a) => v.ids.includes(a.applicant_id))
          .map((a) => ({ applicantId: a.applicant_id, status: a.status, selection: a.selection, payment: a.payment_status }));
        const byId = new Map(v.restore?.map((p) => [p.applicantId, p]));
        qc.setQueryData<DemandDetail>(keys.demand(demandId), {
          ...snap,
          applicants: snap.applicants.map((a) => {
            if (!v.ids.includes(a.applicant_id)) return a;
            const r = byId.get(a.applicant_id);
            const value = r ? (v.change.kind === "status" ? r.status : v.change.kind === "selection" ? r.selection : r.payment) : v.change.value;
            return value ? { ...a, [field(v.change)]: value } : a;
          }),
        });
        return { snap, prev };
      }
      return { snap, prev: [] as Prev[] };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.snap) qc.setQueryData(keys.demand(demandId), ctx.snap);
      toast.error(isApiError(e) ? e.message : "Could not update the applicants.");
    },
    onSuccess: (res, v, ctx) => {
      if (v.restore) return void toast.success("Change undone");
      const label =
        v.change.kind === "status" ? STATUS_LABELS[v.change.value] : v.change.kind === "selection" ? SELECTION_META[v.change.value].label : PAYMENT_META[v.change.value].label;
      const ok = res.total - res.failed;
      const msg = `${ok} ${ok === 1 ? "applicant" : "applicants"} set to ${label}${res.failed ? `. ${res.failed} failed` : ""}`;
      undoToast(msg, ctx?.prev.length ? () => m.mutate({ ids: v.ids, change: v.change, restore: ctx.prev }) : undefined);
    },
    onSettled: (_d, _e, v) => {
      void qc.invalidateQueries({ queryKey: keys.demand(demandId) });
      v.ids.forEach((id) => void qc.invalidateQueries({ queryKey: keys.applicant(id) }));
      void qc.invalidateQueries({ queryKey: keys.dashboard() });
    },
    meta: { silentError: true },
  });
  return m;
}

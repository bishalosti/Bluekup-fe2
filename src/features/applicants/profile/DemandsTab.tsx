import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, Briefcase, ChevronDown, Pencil, RefreshCw } from "lucide-react";
import { isApiError } from "@/api/client";
import type { ApplicantDemand, ApplicantDetail, DemandApplicationFields } from "@/api/types";
import { TRC_STATUSES } from "@/api/types";
import { useRole } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Combobox } from "@/components/shared/Combobox";
import { DateField } from "@/components/shared/DateField";
import { Field } from "@/components/shared/Field";
import { CurrencySelect, CountrySelect } from "@/components/shared/Selects";
import { StatusPill, TrcPill } from "@/components/shared/Pills";
import { EmptyState } from "@/components/shared/States";
import { display, formatDate, formatMoney } from "@/lib/format";
import { TRC_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { usePositionLabel } from "../model";
import { useUpdateApplication } from "../mutations";
import { PaymentControl, SelectionControl } from "./Controls";

/** Demands tab (spec 6.5): one card per demand application. Payment and TRC live here, per demand. */
export function DemandsTab({
  applicant,
  onAddToDemand,
  onUpdateStatus,
}: {
  applicant: ApplicantDetail;
  onAddToDemand: () => void;
  onUpdateStatus: (demandId: string) => void;
}) {
  const can = useCan();
  const cancelled = Boolean(applicant.personal.cancelled);
  const [editing, setEditing] = useState<ApplicantDemand | null>(null);

  if (applicant.demands.length === 0) {
    return (
      <Card>
        <EmptyState title="Not on any demand yet" description="Add this applicant to a demand to start the pipeline." icon={<Briefcase />}>
          {can("application.add") && !cancelled && (
            <Button variant="primary" onClick={onAddToDemand}>
              <Briefcase /> Add to demand
            </Button>
          )}
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {applicant.demands.map((d) => (
        <DemandCard
          key={d.demand_id}
          applicantId={applicant.applicant_id}
          demand={d}
          cancelled={cancelled}
          onEdit={() => setEditing(d)}
          onUpdateStatus={() => onUpdateStatus(d.demand_id)}
        />
      ))}
      {editing && <EditApplicationDialog applicantId={applicant.applicant_id} demand={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

const KEY_DATES: { key: keyof ApplicantDemand; label: string }[] = [
  { key: "interview_date", label: "Interview" },
  { key: "appointment_date", label: "Appointment" },
  { key: "flight_date", label: "Flight" },
];

function DemandCard({
  applicantId,
  demand: d,
  cancelled,
  onEdit,
  onUpdateStatus,
}: {
  applicantId: string;
  demand: ApplicantDemand;
  cancelled: boolean;
  onEdit: () => void;
  onUpdateStatus: () => void;
}) {
  const can = useCan();
  const role = useRole();
  const positionLabel = usePositionLabel();
  const [open, setOpen] = useState(false);
  const isCompany = role === "company";

  const all: { label: string; value: string }[] = [
    { label: "Start date", value: formatDate(d.start_date) },
    { label: "End date", value: formatDate(d.end_date) },
    { label: "Salary", value: d.salary ? formatMoney(d.salary, d.currency) : "—" },
    { label: "Experience (home)", value: display(d.experience_home) },
    { label: "Experience (GCC)", value: display(d.experience_gcp) },
    { label: "Interview result", value: display(d.interview_results) },
    { label: "Interview grade", value: display(d.interview_grade) },
    { label: "Appointment", value: [d.appointment_title, d.appointment_number].filter(Boolean).join(" · ") || "—" },
    { label: "Departure", value: formatDate(d.departure_date) },
    { label: "Flight no", value: display(d.flight_number) },
    { label: "PCC received", value: formatDate(d.pcc_received_date) },
    { label: "PCC apostille", value: formatDate(d.pcc_apostille_date) },
    { label: "Boarding", value: formatDate(d.boarding_date) },
    { label: "Remarks", value: display(d.remarks) },
  ];

  return (
    <Card>
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Link to={`/demands/${d.demand_id}`} className="group inline-flex items-center gap-1 text-[15px] font-semibold hover:underline">
            {d.demand_title || "Demand"}
            <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          </Link>
          <p className="text-sm text-muted-foreground">{[display(d.country), positionLabel(d.position_id)].filter((x) => x !== "—").join(" · ") || "—"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={d.status} onClick={can("application.edit") && !cancelled ? onUpdateStatus : undefined} />
          <SelectionControl applicantId={applicantId} demand={d} disabled={cancelled} />
          {!isCompany && <PaymentControl applicantId={applicantId} demand={d} disabled={cancelled} />}
          {!isCompany && <TrcPill status={d.trc_status} />}
        </div>
      </div>

      {!isCompany && (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t px-5 py-4 text-sm sm:grid-cols-5">
            {KEY_DATES.map((k) => (
              <div key={k.key} className="space-y-0.5">
                <dt className="text-xs text-muted-foreground">{k.label}</dt>
                <dd>{formatDate(d[k.key] as string)}</dd>
              </div>
            ))}
            <div className="space-y-0.5">
              <dt className="text-xs text-muted-foreground">LT number</dt>
              <dd className="tabular">{display(d.lt_number)}</dd>
            </div>
            <div className="space-y-0.5">
              <dt className="text-xs text-muted-foreground">Sticker no</dt>
              <dd className="tabular">{display(d.sticker_number)}</dd>
            </div>
          </dl>

          {open && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t px-5 py-4 text-sm sm:grid-cols-4 animate-in fade-in-0 duration-150">
              {all.map((f) => (
                <div key={f.label} className={cn("min-w-0 space-y-0.5", f.label === "Remarks" && "col-span-2 sm:col-span-4")}>
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="break-words">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-2.5">
            <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              <ChevronDown className={cn("transition-transform duration-150", open && "rotate-180")} />
              {open ? "Fewer details" : "All details"}
            </Button>
            <div className="flex flex-wrap gap-2">
              {can("application.edit") && !cancelled && (
                <>
                  <Button size="sm" onClick={onUpdateStatus}>
                    <RefreshCw /> Update status
                  </Button>
                  <Button size="sm" onClick={onEdit}>
                    <Pencil /> Edit application
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" asChild>
                <Link to={`/demands/${d.demand_id}`}>Open demand</Link>
              </Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

type Draft = Partial<Record<keyof DemandApplicationFields, string>>;

const TEXT_FIELDS: { key: keyof DemandApplicationFields; label: string }[] = [
  { key: "experience_home", label: "Experience (home)" },
  { key: "experience_gcp", label: "Experience (GCC)" },
  { key: "interview_results", label: "Interview result" },
  { key: "interview_grade", label: "Interview grade" },
  { key: "appointment_title", label: "Appointment title" },
  { key: "appointment_number", label: "Appointment no" },
  { key: "flight_number", label: "Flight no" },
  { key: "lt_number", label: "LT number" },
  { key: "sticker_number", label: "Sticker no" },
];

const DATE_FIELDS: { key: keyof DemandApplicationFields; label: string }[] = [
  { key: "start_date", label: "Start date" },
  { key: "end_date", label: "End date" },
  { key: "interview_date", label: "Interview date" },
  { key: "appointment_date", label: "Appointment date" },
  { key: "departure_date", label: "Departure date" },
  { key: "flight_date", label: "Flight date" },
  { key: "pcc_received_date", label: "PCC received" },
  { key: "pcc_apostille_date", label: "PCC apostille" },
  { key: "boarding_date", label: "Boarding date" },
];

/** Edit all fields of one demand application. Sends only what changed (SRS 7.11). */
function EditApplicationDialog({ applicantId, demand, onClose }: { applicantId: string; demand: ApplicantDemand; onClose: () => void }) {
  const update = useUpdateApplication(applicantId);
  const initial: Draft = Object.fromEntries(
    [...TEXT_FIELDS, ...DATE_FIELDS, { key: "country" }, { key: "currency" }, { key: "trc_status" }, { key: "remarks" }, { key: "salary" }].map((f) => [
      f.key,
      demand[f.key as keyof ApplicantDemand] == null ? "" : String(demand[f.key as keyof ApplicantDemand]),
    ]),
  );
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof DemandApplicationFields, v: string | null) => setDraft((d) => ({ ...d, [k]: v ?? "" }));

  useEffect(() => setError(null), [draft]);

  const save = () => {
    const changed: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(draft)) {
      if ((initial[k as keyof Draft] ?? "") === (v ?? "")) continue;
      if (k === "salary") {
        if (v && !/^\d+$/.test(v)) return setError("Salary must be a whole number.");
        changed[k] = v ? Number(v) : null;
      } else changed[k] = v || null;
    }
    if (!Object.keys(changed).length) return onClose();
    update.mutate(
      { demandId: demand.demand_id, fields: changed as Partial<DemandApplicationFields> },
      { onSuccess: onClose, onError: (e) => setError(isApiError(e) ? e.message : "Could not save. Try again.") },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit application</DialogTitle>
          <DialogDescription>{demand.demand_title || "Demand"}. Status, selection and payment are changed from their own controls.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="TRC status">
            <Combobox value={draft.trc_status || null} onChange={(v) => set("trc_status", v)} clearable options={TRC_STATUSES.map((t) => ({ value: t, label: TRC_META[t].label.replace(/^TRC /, "") }))} />
          </Field>
          <Field label="Work country">
            <CountrySelect value={draft.country || null} onChange={(v) => set("country", v)} clearable />
          </Field>
          <div className="grid grid-cols-[1fr_110px] gap-2">
            <Field label="Salary">
              <Input inputMode="numeric" value={draft.salary ?? ""} onChange={(e) => set("salary", e.target.value)} />
            </Field>
            <Field label="Currency">
              <CurrencySelect value={draft.currency || null} onChange={(v) => set("currency", v)} />
            </Field>
          </div>
          {DATE_FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <DateField value={draft[f.key] || null} onChange={(v) => set(f.key, v)} />
            </Field>
          ))}
          {TEXT_FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <Input value={draft[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} />
            </Field>
          ))}
          <Field label="Remarks" className="sm:col-span-2">
            <Textarea rows={3} value={draft.remarks ?? ""} onChange={(e) => set("remarks", e.target.value)} />
          </Field>
        </div>
        {error && <p role="alert" className="rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">{error}</p>}
        <DialogFooter>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={update.isPending} onClick={save}>
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

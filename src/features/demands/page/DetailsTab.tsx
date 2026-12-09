import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { isApiError } from "@/api/client";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useAgencies, useCompanies } from "@/api/queries";
import type { DemandDetail, DemandPosition } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Field } from "@/components/shared/Field";
import { AgencyMultiSelect, CurrencySelect, PositionSelect } from "@/components/shared/Selects";
import { DemandStatusPill } from "@/components/shared/Pills";
import { formatDate, formatMoney, parseDate } from "@/lib/format";
import { DEMAND_STATUS_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { EditableCard } from "../../applicants/profile/EditableCard";
import { CountryCell, ExpiryCell } from "../cells";
import { GENDER_OPTIONS, useDemandPositionLabel } from "../model";
import { useUpdateDemand, type DemandFields } from "../mutations";

/**
 * Details tab (spec 6.8): Basics, positions, job details, agencies. Inline Edit per section.
 * Fields: Admin and Agency (demand.edit). Super Agency cannot edit (F8). Positions and agencies: Admin only.
 */
export function DetailsTab({ demand }: { demand: DemandDetail }) {
  const can = useCan();
  const update = useUpdateDemand(demand.demand_id);
  const companies = useCompanies();
  const canEdit = can("demand.edit");
  const values = demand as unknown as Record<string, unknown>;

  const save = (changed: Record<string, string | null>) => {
    const body: Record<string, unknown> = { ...changed };
    if ("working_hours" in body) body.working_hours = body.working_hours == null ? null : Number(body.working_hours);
    return update.mutateAsync(body as DemandFields);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <EditableCard
        title="Basics"
        canEdit={canEdit}
        onSave={save}
        values={values}
        fields={[
          { name: "title", label: "Title", required: true, wide: true },
          {
            name: "company_id",
            label: "Company",
            kind: canEdit && can("demand.create") ? "select" : "readonly",
            options: (companies.data ?? []).map((c) => ({ value: c.company_id, label: c.name || "Unnamed company" })),
            display: (v) => companies.data?.find((c) => c.company_id === v)?.name ?? "—",
          },
          { name: "country", label: "Country", kind: "country", required: true, display: (v) => <CountryCell value={v as string} /> },
          {
            name: "status",
            label: "Status",
            kind: "select",
            required: true,
            options: (["ACTIVE", "COMPLETED", "CANCELLED"] as const).map((s) => ({ value: s, label: DEMAND_STATUS_META[s].label })),
            display: (v) => <DemandStatusPill status={v as string} />,
          },
          { name: "category", label: "Category" },
          { name: "received_date", label: "Received", kind: "date", display: (v) => formatDate(v as string) },
          {
            name: "expired_date",
            label: "Expires",
            kind: "date",
            validate: (v, all) => {
              const r = parseDate(all.received_date);
              const e = parseDate(v);
              return r && e && e < r ? "Expiry must be on or after the received date" : undefined;
            },
            display: () => <ExpiryCell demand={demand} />,
          },
          {
            name: "working_hours",
            label: "Working hours per day",
            inputMode: "numeric",
            validate: (v) => (v && !(/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 24) ? "Enter 1 to 24" : undefined),
          },
          {
            name: "work_ref_link",
            label: "Work reference link",
            display: (v) =>
              v ? (
                <a href={String(v).startsWith("http") ? String(v) : `https://${v}`} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline">
                  {String(v).replace(/^https?:\/\//, "").slice(0, 40)}
                </a>
              ) : (
                "—"
              ),
          },
          { name: "email", label: "Email for CSV", validate: (v) => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "Enter a valid email address" : undefined) },
        ]}
      />

      <PositionsCard demand={demand} />

      <EditableCard
        title="Job details"
        canEdit={canEdit}
        onSave={save}
        values={values}
        fields={[
          { name: "description", label: "Job details", kind: "textarea", wide: true },
          { name: "requirements", label: "Requirements", kind: "textarea", wide: true },
          // "Benefits" matches the API field (spec 6.7).
          { name: "benefits", label: "Benefits", kind: "textarea", wide: true },
          { name: "remarks", label: "Remarks", kind: "textarea", wide: true },
        ]}
      />

      <AgenciesCard demand={demand} />
    </div>
  );
}

/* ---------- Positions ---------- */

function usePositionRow(demandId: string) {
  const qc = useQueryClient();
  const done = (msg: string) => {
    toast.success(msg);
    void qc.invalidateQueries({ queryKey: keys.demand(demandId) });
    void qc.invalidateQueries({ queryKey: keys.demandsAll() });
  };
  return {
    save: useMutation({
      mutationFn: (v: { id?: string; body: Omit<DemandPosition, "demand_position_id" | "position_label"> }) =>
        v.id ? ep.demands.updatePosition(demandId, v.id, v.body) : ep.demands.addPosition(demandId, v.body),
      meta: { silentError: true },
      onSuccess: (_d, v) => done(v.id ? "Position updated" : "Position added"),
    }),
    remove: useMutation({
      mutationFn: (id: string) => ep.demands.removePosition(demandId, id),
      onSuccess: () => done("Position removed"),
    }),
  };
}

function PositionsCard({ demand }: { demand: DemandDetail }) {
  const can = useCan();
  const label = useDemandPositionLabel();
  const manage = can("demand.positions.manage");
  const { remove } = usePositionRow(demand.demand_id);
  const [editing, setEditing] = useState<DemandPosition | "new" | null>(null);
  const [removing, setRemoving] = useState<DemandPosition | null>(null);
  const filledBy = (id: string) => demand.applicants.filter((a) => a.demand_position_id === id && a.selection === "SELECTED").length;
  const onIt = (id: string) => demand.applicants.filter((a) => a.demand_position_id === id).length;

  return (
    <Card className="flex flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
        <h3 className="text-[15px] font-semibold">Positions</h3>
        {manage ? (
          <Button variant="ghost" size="sm" onClick={() => setEditing("new")}>
            <Plus /> Add position
          </Button>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5" /> Admin manages positions
          </span>
        )}
      </div>
      {demand.positions.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">No positions yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="h-9 px-5 font-medium">Position</th>
                <th className="h-9 px-2 text-right font-medium">Filled</th>
                <th className="h-9 px-2 font-medium">Salary</th>
                <th className="h-9 px-2 font-medium">Terms</th>
                {manage && <th className="h-9 px-2" />}
              </tr>
            </thead>
            <tbody>
              {demand.positions.map((p) => (
                <tr key={p.demand_position_id} className="border-t">
                  <td className="px-5 py-2.5 font-medium">{label(p)}</td>
                  <td className="tabular px-2 text-right whitespace-nowrap">
                    {filledBy(p.demand_position_id)}/{p.open_positions ?? 0}
                  </td>
                  <td className="px-2 whitespace-nowrap">{p.salary ? formatMoney(p.salary, p.currency) : "—"}</td>
                  <td className="px-2 text-xs text-muted-foreground">
                    {[
                      p.period_in_months ? `${p.period_in_months} months` : null,
                      p.gender && p.gender !== "ANY" ? GENDER_OPTIONS.find((g) => g.value === p.gender?.toUpperCase())?.label : null,
                      p.min_age || p.max_age ? `Age ${p.min_age ?? "?"} to ${p.max_age ?? "?"}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </td>
                  {manage && (
                    <td className="px-2">
                      <div className="flex justify-end">
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${label(p)}`} onClick={() => setEditing(p)}>
                          <Pencil />
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${label(p)}`} className="hover:text-destructive" onClick={() => setRemoving(p)}>
                          <Trash2 />
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <PositionDialog demandId={demand.demand_id} position={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing ? label(removing) : "position"}?`}
        description={
          removing && onIt(removing.demand_position_id)
            ? `${onIt(removing.demand_position_id)} applicants are on this position. They stay on the demand without a position. This cannot be undone.`
            : "The position is removed from this demand. This cannot be undone."
        }
        confirmLabel="Remove position"
        onConfirm={() => removing && remove.mutateAsync(removing.demand_position_id).then(() => setRemoving(null))}
      />
    </Card>
  );
}

function PositionDialog({ demandId, position, onClose }: { demandId: string; position: DemandPosition | null; onClose: () => void }) {
  const { save } = usePositionRow(demandId);
  const s = (v?: number | string | null) => (v == null ? "" : String(v));
  const [v, setV] = useState({
    position_id: position?.position_id ?? "",
    open_positions: s(position?.open_positions),
    salary: s(position?.salary),
    currency: position?.currency ?? "",
    period_in_months: s(position?.period_in_months),
    gender: position?.gender?.toUpperCase() ?? "ANY",
    min_age: s(position?.min_age),
    max_age: s(position?.max_age),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = (k: keyof typeof v, val: string | null) => setV((x) => ({ ...x, [k]: val ?? "" }));
  const int = (x: string) => /^\d+$/.test(x.trim());

  const submit = () => {
    const e: Record<string, string> = {};
    if (!v.position_id) e.position_id = "Choose a position";
    if (!int(v.open_positions) || Number(v.open_positions) < 1) e.open_positions = "Enter the number of seats";
    if (v.salary && !int(v.salary)) e.salary = "Whole number";
    if (v.salary && !v.currency) e.currency = "Choose the currency";
    for (const k of ["period_in_months", "min_age", "max_age"] as const) if (v[k] && !int(v[k])) e[k] = "Whole number";
    if (v.min_age && v.max_age && Number(v.min_age) > Number(v.max_age)) e.max_age = "At least the min age";
    setErrors(e);
    if (Object.keys(e).length) return;
    const n = (x: string) => (x.trim() ? Number(x) : null);
    save.mutate(
      {
        id: position?.demand_position_id,
        body: {
          position_id: v.position_id,
          open_positions: Number(v.open_positions),
          salary: n(v.salary),
          currency: v.currency || null,
          period_in_months: n(v.period_in_months),
          gender: v.gender === "ANY" ? null : v.gender,
          min_age: n(v.min_age),
          max_age: n(v.max_age),
        },
      },
      { onSuccess: onClose, onError: (err) => setFormError(isApiError(err) ? err.message : "Could not save.") },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{position ? "Edit position" : "Add position"}</DialogTitle>
          <DialogDescription>Saved straight to this demand.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Position" required error={errors.position_id} className="sm:col-span-2">
            <PositionSelect value={v.position_id || null} onChange={(x) => set("position_id", x)} allowCreate />
          </Field>
          <Field label="Seats" required error={errors.open_positions}>
            <Input inputMode="numeric" value={v.open_positions} onChange={(e) => set("open_positions", e.target.value)} />
          </Field>
          <Field label="Period (months)" error={errors.period_in_months}>
            <Input inputMode="numeric" value={v.period_in_months} onChange={(e) => set("period_in_months", e.target.value)} />
          </Field>
          <Field label="Salary" error={errors.salary}>
            <Input inputMode="numeric" value={v.salary} onChange={(e) => set("salary", e.target.value)} />
          </Field>
          <Field label="Currency" error={errors.currency}>
            <CurrencySelect value={v.currency || null} onChange={(x) => set("currency", x)} />
          </Field>
          <Field label="Min age" error={errors.min_age}>
            <Input inputMode="numeric" value={v.min_age} onChange={(e) => set("min_age", e.target.value)} />
          </Field>
          <Field label="Max age" error={errors.max_age}>
            <Input inputMode="numeric" value={v.max_age} onChange={(e) => set("max_age", e.target.value)} />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <span className="text-sm text-muted-foreground">Gender</span>
            <div className="flex rounded-[var(--radius-control)] border p-0.5" role="radiogroup" aria-label="Gender">
              {GENDER_OPTIONS.map((g) => (
                <button
                  key={g.value}
                  type="button"
                  role="radio"
                  aria-checked={v.gender === g.value}
                  onClick={() => set("gender", g.value)}
                  className={cn("h-7 rounded-[6px] px-3 text-xs transition-colors", v.gender === g.value ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {formError && (
          <p role="alert" className="rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
            {formError}
          </p>
        )}
        <DialogFooter>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>
            {position ? "Save position" : "Add position"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Agencies ---------- */

function AgenciesCard({ demand }: { demand: DemandDetail }) {
  const can = useCan();
  // Assigning agencies is part of setting up the demand: Admin only.
  const manage = can("demand.create");
  const agencies = useAgencies();
  const update = useUpdateDemand(demand.demand_id);
  const [draft, setDraft] = useState<string[] | null>(null);
  const names = demand.agencies.map((id) => agencies.data?.find((a) => a.agency_id === id)?.name).filter(Boolean) as string[];
  const hidden = demand.agencies.length - names.length;

  return (
    <Card>
      <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
        <h3 className="text-[15px] font-semibold">Agencies</h3>
        {manage && !draft && (
          <Button variant="ghost" size="sm" onClick={() => setDraft(demand.agencies)}>
            <Pencil /> Edit
          </Button>
        )}
      </div>
      {draft ? (
        <div className="space-y-4 p-5">
          <Field label="Assigned agencies">
            <AgencyMultiSelect value={draft} onChange={setDraft} placeholder="Search agencies" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setDraft(null)} disabled={update.isPending}>
              Cancel
            </Button>
            <Button variant="primary" loading={update.isPending} onClick={() => update.mutate({ agencies: draft }, { onSuccess: () => setDraft(null) })}>
              Save
            </Button>
          </div>
        </div>
      ) : (
        <div className="p-5">
          {agencies.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : names.length || hidden > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {names.map((n) => (
                <span key={n} className="inline-flex h-7 items-center rounded-full bg-muted px-3 text-sm">
                  {n}
                </span>
              ))}
              {hidden > 0 && <span className="inline-flex h-7 items-center px-1 text-sm text-muted-foreground">+{hidden} other {hidden === 1 ? "agency" : "agencies"}</span>}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Head office only. No agencies assigned.</p>
          )}
        </div>
      )}
    </Card>
  );
}

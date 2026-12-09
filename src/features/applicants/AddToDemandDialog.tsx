import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { isApiError } from "@/api/client";
import { useDemandsList } from "@/api/queries";
import type { ApplicantDemand, Demand } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Combobox } from "@/components/shared/Combobox";
import { Field } from "@/components/shared/Field";
import { formatDate } from "@/lib/format";
import { positionSummary, useDemandPositionLabel } from "../demands/model";
import { useAddToDemand } from "./mutations";
import { expiryState } from "./model";

export interface AddTarget {
  applicant_id: string;
  name?: string | null;
  /** Known when opened from a profile or quick view; enables warnings. */
  pp_expiration_date?: string | null;
  demands?: ApplicantDemand[];
}

/** Position option text with a label, never a raw id (spec F4). */
export function usePositionText() {
  const label = useDemandPositionLabel();
  return (p: Demand["positions"][number]) => positionSummary(p, label(p));
}

/**
 * Add one or more applicants to a demand and position (spec 6.3, 6.8).
 * Position is required when the demand has more than one; demand_position_id is always sent.
 */
export function AddToDemandDialog({
  open,
  onOpenChange,
  targets,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  targets: AddTarget[];
  onDone?: () => void;
}) {
  // Loaded on open only: the dialog is mounted (closed) on the profile, quick view and list.
  const demandsQ = useDemandsList({ status: ["ACTIVE"], limit: 100 }, { enabled: open });
  const [demandId, setDemandId] = useState<string | null>(null);
  const [dpId, setDpId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const add = useAddToDemand();
  const positionText = usePositionText();

  useEffect(() => {
    if (!open) {
      setDemandId(null);
      setDpId(null);
      setError(null);
    }
  }, [open]);

  const demand = demandsQ.items.find((d) => d.demand_id === demandId);
  const positions = useMemo(() => demand?.positions ?? [], [demand]);

  useEffect(() => {
    setDpId(positions.length === 1 ? positions[0].demand_position_id : null);
  }, [positions]);

  const warnings = useMemo(() => {
    const out: string[] = [];
    for (const t of targets) {
      const who = targets.length > 1 ? `${t.name || "An applicant"}: ` : "";
      if (t.pp_expiration_date !== undefined) {
        const s = expiryState(t.pp_expiration_date, 0);
        if (s === "expired") out.push(`${who}passport expired on ${formatDate(t.pp_expiration_date)}. The API will refuse this.`);
        if (s === "unknown") out.push(`${who}passport expiry date is missing. Add it before adding to a demand.`);
      }
      const active = t.demands?.find((d) => d.demand_id !== demandId && (d.selection === "PROCESSING" || d.selection === "SELECTED"));
      if (active) out.push(`${who}already ${active.selection === "SELECTED" ? "Selected" : "Processing"} on ${active.demand_title || "another demand"}. Revoke or reject there first.`);
      if (demandId && t.demands?.some((d) => d.demand_id === demandId)) out.push(`${who}already on this demand.`);
    }
    return out;
  }, [targets, demandId]);

  const submit = () => {
    if (!demand || !dpId) return;
    setError(null);
    add.mutate(
      { demandId: demand.demand_id, demandTitle: demand.title, items: targets.map((t) => ({ applicant_id: t.applicant_id, demand_position_id: dpId })) },
      {
        onSuccess: () => {
          onOpenChange(false);
          onDone?.();
        },
        onError: (e) => setError(isApiError(e) ? e.message : "Could not add to the demand."),
      },
    );
  };

  const title = targets.length === 1 ? `Add ${targets[0].name || "applicant"} to a demand` : `Add ${targets.length} applicants to a demand`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Only active demands you can access are listed.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Demand" required>
            <Combobox
              value={demandId}
              onChange={setDemandId}
              loading={demandsQ.isLoading}
              placeholder={demandsQ.error ? "Could not load demands" : "Select demand"}
              searchPlaceholder="Search demands"
              emptyText="No active demands"
              options={demandsQ.items.map((d) => ({
                value: d.demand_id,
                label: d.title || "Untitled demand",
                hint: d.country ?? undefined,
              }))}
            />
          </Field>

          {demand && (
            <Field
              label="Position"
              required
              hint={positions.length === 0 ? undefined : positions.length === 1 ? "This demand has one position." : "Choose the position they are applying for."}
              error={positions.length === 0 ? "This demand has no positions yet. Ask an admin to add one." : undefined}
            >
              <Combobox
                value={dpId}
                onChange={setDpId}
                disabled={positions.length === 0}
                placeholder="Select position"
                options={positions.map((p) => ({ value: p.demand_position_id, label: positionText(p) }))}
              />
            </Field>
          )}

          {warnings.length > 0 && (
            <ul className="space-y-1.5 rounded-[var(--radius-control)] bg-status-amber-bg px-3 py-2.5 text-sm text-status-amber-fg">
              {warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}
                </li>
              ))}
            </ul>
          )}

          {error && (
            <p role="alert" className="rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2.5 text-sm text-status-red-fg">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!demand || !dpId} loading={add.isPending} onClick={submit}>
            Add to demand
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

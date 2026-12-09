import { useEffect, useState } from "react";
import type { ApplicantDemand, ApplicantDemandStatus } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Combobox } from "@/components/shared/Combobox";
import { Field } from "@/components/shared/Field";
import { StatusPill, ToneDot } from "@/components/shared/Pills";
import { STAGES, STATUS_LABELS } from "@/lib/status";
import { useUpdateStatus } from "../mutations";

const STATUS_OPTIONS = STAGES.flatMap((stage) =>
  stage.statuses.map((s) => ({
    value: s,
    label: STATUS_LABELS[s],
    keywords: [stage.label],
    icon: <ToneDot tone={stage.tone} />,
    hint: stage.label,
  })),
);

/** Update the pipeline status of one demand application, with remarks (spec 6.5 header). */
export function StatusDialog({
  open,
  onOpenChange,
  applicantId,
  demands,
  initialDemandId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  applicantId: string;
  demands: ApplicantDemand[];
  initialDemandId?: string;
}) {
  const [demandId, setDemandId] = useState<string | null>(initialDemandId ?? demands[0]?.demand_id ?? null);
  const [status, setStatus] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const update = useUpdateStatus();
  const demand = demands.find((d) => d.demand_id === demandId);

  useEffect(() => {
    if (open) {
      setDemandId(initialDemandId ?? demands[0]?.demand_id ?? null);
      setStatus(null);
      setRemarks("");
    }
  }, [open, initialDemandId, demands]);

  const submit = () => {
    if (!demand || !status) return;
    update.mutate({ applicantId, demandId: demand.demand_id, status: status as ApplicantDemandStatus, remarks, previous: demand.status });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update status</DialogTitle>
          <DialogDescription>The change is saved to the status history with your name.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {demands.length > 1 && (
            <Field label="Demand" required>
              <Combobox value={demandId} onChange={setDemandId} options={demands.map((d) => ({ value: d.demand_id, label: d.demand_title || "Demand" }))} />
            </Field>
          )}
          {demand && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              Current: <StatusPill status={demand.status} />
            </p>
          )}
          <Field label="New status" required>
            <Combobox value={status} onChange={setStatus} options={STATUS_OPTIONS.filter((o) => o.value !== demand?.status)} placeholder="Select status" searchPlaceholder="Search statuses or stages" />
          </Field>
          <Field label="Remarks" hint="Optional. Visible in the timeline.">
            <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!demand || !status} onClick={submit}>
            Update status
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

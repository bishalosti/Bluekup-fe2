import { useState } from "react";
import { Ban, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { isApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Field } from "@/components/shared/Field";
import { useUpdateApplicant } from "./mutations";

/**
 * Cancel an applicant (rule F16), as the old app does:
 * PATCH /applicants/{id} { personal: { cancelled: true, cancelled_remarks } }. A reason is required.
 */
export function CancelApplicantDialog({
  applicantId,
  name,
  open,
  onOpenChange,
}: {
  applicantId: string;
  name: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const update = useUpdateApplicant(applicantId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const trimmed = reason.trim();

  const close = (o: boolean) => {
    if (update.isPending) return;
    onOpenChange(o);
    if (!o) {
      setReason("");
      setError(null);
    }
  };

  const submit = () => {
    if (!trimmed) return setError("Give a reason for cancelling.");
    update.mutate(
      { personal: { cancelled: true, cancelled_remarks: trimmed } },
      {
        onSuccess: () => {
          toast.success(`${name} cancelled`);
          close(false);
        },
        onError: (e) => setError(isApiError(e) ? e.message : "Could not cancel the applicant. Try again."),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel {name}?</DialogTitle>
          <DialogDescription>They stay on record but can't move through demands. You can reactivate them later.</DialogDescription>
        </DialogHeader>
        <Field label="Reason" required error={error ?? undefined}>
          <Textarea
            autoFocus
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Withdrew after the medical"
            disabled={update.isPending}
          />
        </Field>
        <DialogFooter>
          <Button variant="ghost" disabled={update.isPending} onClick={() => close(false)}>
            Keep applicant
          </Button>
          <Button variant="destructive" disabled={!trimmed || update.isPending} onClick={submit}>
            {update.isPending ? <Loader2 className="animate-spin" /> : <Ban />}
            Cancel applicant
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

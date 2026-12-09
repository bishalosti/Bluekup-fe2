import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useDeleteApplicants } from "./mutations";

/**
 * Delete is permanent (the API also removes stored files), so a single delete asks for the passport number.
 */
export function DeleteApplicantDialog({
  open,
  onOpenChange,
  targets,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  targets: { applicant_id: string; name?: string | null; pp_number?: string | null }[];
  onDeleted?: () => void;
}) {
  const del = useDeleteApplicants();
  const single = targets.length === 1 ? targets[0] : null;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={single ? `Delete ${single.name || "this applicant"}?` : `Delete ${targets.length} applicants?`}
      description="This permanently deletes the profile, demand applications and every stored file, including passport scans. It cannot be undone."
      confirmLabel={single ? "Delete applicant" : `Delete ${targets.length} applicants`}
      confirmText={single?.pp_number || undefined}
      onConfirm={() => del.mutateAsync(targets.map((t) => t.applicant_id)).then(() => onDeleted?.())}
    />
  );
}

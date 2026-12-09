import { useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Confirmation for destructive or irreversible actions only (spec 2.1).
 * `confirmText` makes the user type a word (e.g. the passport number) for high-risk deletes.
 */
export function ConfirmDialog({
  trigger,
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Delete",
  destructive = true,
  confirmText,
  onConfirm,
}: {
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  confirmText?: string;
  /** May return a promise; the dialog stays open with a spinner until it settles. */
  onConfirm: () => unknown | Promise<unknown>;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const isOpen = open ?? internalOpen;
  const setOpen = (v: boolean) => {
    if (busy) return;
    if (!v) setTyped("");
    onOpenChange?.(v);
    setInternalOpen(v);
  };

  const run = async () => {
    setBusy(true);
    try {
      await onConfirm();
      setBusy(false);
      setOpen(false);
    } catch {
      setBusy(false); // error toast comes from the mutation cache
    }
  };

  const blocked = confirmText ? typed.trim() !== confirmText : false;

  return (
    <AlertDialog open={isOpen} onOpenChange={setOpen}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent>
        <div className="space-y-1.5">
          <AlertDialogTitle className="text-base font-semibold">{title}</AlertDialogTitle>
          {description && <AlertDialogDescription className="text-sm text-muted-foreground">{description}</AlertDialogDescription>}
        </div>
        {confirmText && (
          <div className="space-y-2">
            <Label htmlFor="confirm-text">
              Type <span className="font-mono font-semibold">{confirmText}</span> to confirm
            </Label>
            <Input id="confirm-text" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogCancel asChild>
            <Button disabled={busy}>Cancel</Button>
          </AlertDialogCancel>
          <Button variant={destructive ? "destructive" : "primary"} loading={busy} disabled={blocked} onClick={run}>
            {confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

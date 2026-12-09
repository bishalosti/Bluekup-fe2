import { useState, type FormEvent, type ReactNode } from "react";
import { Sheet, SheetCloseButton, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./ConfirmDialog";

/**
 * Create / edit drawer for small entities (company, agency, user).
 * Pass `dirty` to warn before closing with unsaved changes.
 */
export function FormDrawer({
  open,
  onOpenChange,
  title,
  description,
  submitLabel = "Save",
  onSubmit,
  submitting,
  dirty,
  footerExtra,
  children,
  size = "sm",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  submitLabel?: string;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  submitting?: boolean;
  dirty?: boolean;
  footerExtra?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const [confirmClose, setConfirmClose] = useState(false);

  const requestClose = (next: boolean) => {
    if (!next && dirty && !submitting) {
      setConfirmClose(true);
      return;
    }
    onOpenChange(next);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={requestClose}>
        <SheetContent size={size} aria-describedby={description ? undefined : undefined}>
          <form onSubmit={onSubmit} className="flex h-full flex-col" noValidate>
            <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
              <div className="space-y-1">
                <SheetTitle className="text-base font-semibold">{title}</SheetTitle>
                {description ? (
                  <SheetDescription className="text-sm text-muted-foreground">{description}</SheetDescription>
                ) : (
                  <SheetDescription className="sr-only">Form</SheetDescription>
                )}
              </div>
              <SheetCloseButton />
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">{children}</div>
            <div className="flex items-center justify-between gap-2 border-t bg-card px-5 py-3">
              <div>{footerExtra}</div>
              <div className="flex gap-2">
                <Button type="button" onClick={() => requestClose(false)} disabled={submitting}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={submitting}>
                  {submitLabel}
                </Button>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Discard changes?"
        description="You have unsaved changes. They will be lost if you close this form."
        confirmLabel="Discard"
        onConfirm={() => onOpenChange(false)}
      />
    </>
  );
}

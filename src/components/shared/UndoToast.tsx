import { toast } from "sonner";

/**
 * Success toast with an Undo action, used after optimistic updates
 * (status, selection, payment, custody).
 */
export function undoToast(message: string, onUndo?: () => void, opts: { description?: string; duration?: number } = {}) {
  return toast.success(message, {
    description: opts.description,
    duration: opts.duration ?? 6000,
    action: onUndo ? { label: "Undo", onClick: onUndo } : undefined,
  });
}

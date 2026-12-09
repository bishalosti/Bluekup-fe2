import { Toaster as Sonner } from "sonner";
import { usePrefs } from "@/stores/prefs";

export function Toaster() {
  const resolved = usePrefs((s) => s.resolvedTheme);
  return (
    <Sonner
      theme={resolved}
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: "!rounded-[var(--radius-card)] !border !border-border !bg-popover !text-popover-foreground !shadow-soft !font-sans",
          description: "!text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground !rounded-md !font-medium",
          cancelButton: "!bg-muted !text-foreground !rounded-md",
        },
      }}
    />
  );
}

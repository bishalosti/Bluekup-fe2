import { env } from "@/lib/env";
import { CalendarX2, LogOut, Mail, RotateCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { signOut, useSession } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/layout/Brand";

const SUPPORT_EMAIL = env.supportEmail;

/** Full-page screen for 403 "Subscription expired" (spec 5.3, 8). Replaces raw error toasts. */
export function SubscriptionExpired({ message }: { message: string }) {
  const qc = useQueryClient();
  const user = useSession((s) => s.user);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-md space-y-6 text-center">
        <BrandMark className="mx-auto" />
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-status-amber-bg text-status-amber-fg">
          <CalendarX2 className="size-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold tracking-[-0.02em]">Your subscription has expired</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
          <p className="text-sm text-muted-foreground">
            {user?.role === "admin"
              ? "Renew to restore access for everyone in your agency. Your data is safe."
              : "Ask your agency administrator to renew. Your data is safe."}
          </p>
        </div>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          {SUPPORT_EMAIL && (
            <Button variant="primary" asChild>
              <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Bluekup subscription renewal")}`}>
                <Mail /> Contact Bluekup
              </a>
            </Button>
          )}
          <Button
            onClick={() => {
              useSession.getState().setSubscriptionExpired(null);
              void qc.invalidateQueries();
            }}
          >
            <RotateCw /> I have renewed, try again
          </Button>
          <Button variant="ghost" onClick={signOut}>
            <LogOut /> Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

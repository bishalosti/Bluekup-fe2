import { useState } from "react";
import { CalendarClock, CalendarPlus, Mail, XCircle } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import type { Manpower } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Field } from "@/components/shared/Field";
import { Pill } from "@/components/shared/Pills";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SUB_LABEL, SUB_TONE, daysLeftText, subscriptionOf } from "./tenant";

const PRESETS = [30, 90, 180, 365];

/**
 * Subscription card (spec 6.13 Settings, 6.14 Tenant page): plan, end date, days left.
 * Extend and cancel are Super Admin only (permission map, B8); Admin sees a renewal contact instead.
 */
export function SubscriptionCard({ tenant, className }: { tenant: Manpower; className?: string }) {
  const can = useCan();
  const manage = can("subscription.extend");
  const sub = subscriptionOf(tenant);
  const [extendOpen, setExtendOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);


  return (
    <Card className={cn("p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-full bg-primary-soft text-primary-soft-foreground">
            <CalendarClock className="size-4.5" />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold">Subscription</h2>
            <p className="text-sm text-muted-foreground">{tenant.subscription_type || "No plan set"}</p>
          </div>
        </div>
        <Pill tone={SUB_TONE[sub.status]} dot>
          {SUB_LABEL[sub.status]}
        </Pill>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs text-muted-foreground">Ends on</dt>
          <dd className="mt-0.5 text-sm font-medium">{formatDate(sub.end, "Not set")}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Time left</dt>
          <dd className={cn("tabular mt-0.5 text-sm font-medium", sub.status === "expired" && "text-destructive", sub.status === "expiring" && "text-status-amber-fg")}>
            {daysLeftText(sub.daysLeft)}
          </dd>
        </div>
      </dl>

      {manage ? (
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" size="sm" onClick={() => setExtendOpen(true)}>
            <CalendarPlus /> Extend
          </Button>
          {sub.status !== "expired" && sub.status !== "none" && (
            <Button variant="destructive-ghost" size="sm" onClick={() => setCancelOpen(true)}>
              <XCircle /> Cancel subscription
            </Button>
          )}
        </div>
      ) : (
        (sub.status === "expiring" || sub.status === "expired") && (
          <p className="mt-5 rounded-[var(--radius-control)] bg-muted px-3 py-2.5 text-sm text-muted-foreground">
            To renew, contact Bluekup
            {env.supportEmail && (
              <>
                {" "}
                at{" "}
                <a className="inline-flex items-center gap-1 font-medium text-foreground hover:underline" href={`mailto:${env.supportEmail}?subject=${encodeURIComponent(`Renew subscription: ${tenant.name ?? ""}`)}`}>
                  <Mail className="size-3.5" />
                  {env.supportEmail}
                </a>
              </>
            )}
            .
          </p>
        )
      )}

      {manage && (
        <>
          <ExtendDialog tenant={tenant} open={extendOpen} onOpenChange={setExtendOpen} />
          <CancelSubscriptionDialog tenant={tenant} open={cancelOpen} onOpenChange={setCancelOpen} />
        </>
      )}
    </Card>
  );
}

function useRefreshTenant(id: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.manpower(id) });
    void qc.invalidateQueries({ queryKey: keys.tenants() });
  };
}

export function CancelSubscriptionDialog({ tenant, open, onOpenChange }: { tenant: Manpower; open: boolean; onOpenChange: (o: boolean) => void }) {
  const refresh = useRefreshTenant(tenant.manpower_id);
  const cancel = useMutation({
    mutationFn: () => ep.manpowers.subscription(tenant.manpower_id, { cancel_subscription: true }),
    onSuccess: () => {
      refresh();
      toast.success(`${tenant.name || "Tenant"} subscription cancelled`, { description: "Their users can no longer sign in." });
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Cancel ${tenant.name || "this tenant"}'s subscription?`}
      description="The end date is set to yesterday, so all of their users are blocked straight away. You can extend it again later."
      confirmLabel="Cancel subscription"
      confirmText={tenant.name ?? undefined}
      onConfirm={() => cancel.mutateAsync()}
    />
  );
}

export function ExtendDialog({ tenant, open, onOpenChange }: { tenant: Manpower; open: boolean; onOpenChange: (o: boolean) => void }) {
  const onDone = useRefreshTenant(tenant.manpower_id);
  const [days, setDays] = useState("30");
  const n = Number(days);
  const valid = Number.isInteger(n) && n > 0 && n <= 3650;
  const sub = subscriptionOf(tenant);
  // SRS 6.6: extends from the current end date when it is in the future, otherwise from today.
  const from = sub.end && (sub.daysLeft ?? -1) > 0 ? sub.end : new Date();
  const newEnd = valid ? new Date(from.getTime() + n * 86_400_000) : null;

  const extend = useMutation({
    mutationFn: () => ep.manpowers.subscription(tenant.manpower_id, { days_extension: n }),
    onSuccess: () => {
      onDone();
      toast.success("Subscription extended", { description: newEnd ? `Now ends ${formatDate(newEnd)}.` : undefined });
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !extend.isPending && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) extend.mutate();
          }}
          className="space-y-5"
        >
          <DialogHeader>
            <DialogTitle>Extend subscription</DialogTitle>
            <DialogDescription>{tenant.name}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Quick choices">
            {PRESETS.map((p) => (
              <Button key={p} type="button" size="sm" variant={n === p ? "primary" : "secondary"} aria-pressed={n === p} onClick={() => setDays(String(p))}>
                {p === 365 ? "1 year" : `${p} days`}
              </Button>
            ))}
          </div>
          <Field label="Days to add" required error={days && !valid ? "Enter a whole number from 1 to 3650" : undefined}>
            <Input type="number" inputMode="numeric" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
          <p className="text-sm text-muted-foreground">
            {newEnd ? (
              <>
                New end date: <span className="font-medium text-foreground">{formatDate(newEnd)}</span>
                {sub.end && (sub.daysLeft ?? -1) > 0 ? " (added to the current end date)" : " (counted from today)"}
              </>
            ) : (
              " "
            )}
          </p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={extend.isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={extend.isPending} disabled={!valid}>
              Extend
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

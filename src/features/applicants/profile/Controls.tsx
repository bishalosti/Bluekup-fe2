import { ChevronDown } from "lucide-react";
import type { ApplicantDemand, PaymentStatus, SelectionStatus } from "@/api/types";
import { PAYMENT_STATUSES, SELECTION_STATUSES } from "@/api/types";
import { useCan } from "@/auth/useCan";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PaymentPill, SelectionPill } from "@/components/shared/Pills";
import { PAYMENT_META, SELECTION_META } from "@/lib/status";
import { useUpdatePayment, useUpdateSelection } from "../mutations";

const triggerClass =
  "inline-flex items-center gap-0.5 rounded-full transition-shadow hover:ring-2 hover:ring-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60";

/** Selection pill that becomes a menu when the role may change selection (Company included). */
export function SelectionControl({ applicantId, demand, disabled }: { applicantId: string; demand: ApplicantDemand; disabled?: boolean }) {
  const can = useCan();
  const update = useUpdateSelection();
  if (!can("application.selection") || disabled) return <SelectionPill selection={demand.selection} />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={triggerClass} aria-label="Change selection">
        {demand.selection ? <SelectionPill selection={demand.selection} /> : <span className="text-sm text-muted-foreground">Set selection</span>}
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuLabel>Selection</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={demand.selection ?? ""}
          onValueChange={(v) =>
            update.mutate({ applicantId, demandId: demand.demand_id, selection: v as SelectionStatus, previous: demand.selection ?? null })
          }
        >
          {SELECTION_STATUSES.map((s) => (
            <DropdownMenuRadioItem key={s} value={s}>
              {SELECTION_META[s].label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Payment is editable only for Admin and Super Admin (spec F9, 5.2); everyone else sees a read-only pill. */
export function PaymentControl({ applicantId, demand, disabled }: { applicantId: string; demand: ApplicantDemand; disabled?: boolean }) {
  const can = useCan();
  const update = useUpdatePayment();
  if (!can("application.payment") || disabled) return <PaymentPill status={demand.payment_status} />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={triggerClass} aria-label="Set payment">
        {demand.payment_status ? <PaymentPill status={demand.payment_status} /> : <span className="text-sm text-muted-foreground">Set payment</span>}
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        <DropdownMenuLabel>Payment</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={demand.payment_status ?? ""}
          onValueChange={(v) =>
            update.mutate({ applicantId, demandId: demand.demand_id, payment: v as PaymentStatus, previous: demand.payment_status ?? null })
          }
        >
          {PAYMENT_STATUSES.map((s) => (
            <DropdownMenuRadioItem key={s} value={s}>
              {PAYMENT_META[s].label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

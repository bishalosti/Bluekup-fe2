import type { Demand } from "@/api/types";
import { Pill } from "@/components/shared/Pills";
import { findCountry } from "@/lib/countries";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isExpiredActive, useDemandPositionLabel } from "./model";

/** Small demand cells shared by the staff list, the demand page and the Company portal. */

export function CountryCell({ value }: { value?: string | null }) {
  const c = findCountry(value);
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {c && <span aria-hidden>{c.flag}</span>}
      {c?.name ?? value}
    </span>
  );
}

/** Position chips. `inline` keeps them on one line (tables): two chips, then "+N" with the rest in a tooltip. */
export function PositionChips({ demand, max = 3, inline }: { demand: Pick<Demand, "positions">; max?: number; inline?: boolean }) {
  const label = useDemandPositionLabel();
  if (!demand.positions.length) return <span className="text-sm text-muted-foreground">No positions</span>;
  const shown = demand.positions.slice(0, inline ? Math.min(max, 2) : max);
  const rest = demand.positions.length - shown.length;
  const all = demand.positions.map((p) => `${label(p)}${p.open_positions ? ` ×${p.open_positions}` : ""}`).join(", ");
  return (
    <div className={cn("flex gap-1", inline ? "flex-nowrap" : "flex-wrap")} title={rest > 0 ? all : undefined}>
      {shown.map((p) => (
        <span key={p.demand_position_id} className="inline-flex h-6 items-center whitespace-nowrap rounded-full bg-muted px-2 text-xs">
          {label(p)}
          {p.open_positions ? <span className="tabular ml-1 text-muted-foreground">×{p.open_positions}</span> : null}
        </span>
      ))}
      {rest > 0 && <span className="inline-flex h-6 shrink-0 items-center rounded-full px-1.5 text-xs text-muted-foreground">+{rest}</span>}
    </div>
  );
}

export function SeatsBar({ filled, total, className }: { filled: number | null; total: number; className?: string }) {
  if (!total) return <span className="text-sm text-muted-foreground">—</span>;
  if (filled == null)
    return (
      <span className="tabular text-sm text-muted-foreground" title="Open the demand to see how many seats are filled">
        {total} seats
      </span>
    );
  const pct = Math.min(100, Math.round((filled / total) * 100));
  return (
    <div className={cn("flex min-w-28 items-center gap-2", className)}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={filled} aria-valuemin={0} aria-valuemax={total} aria-label="Seats filled">
        <div className={cn("h-full rounded-full transition-[width] duration-200", pct >= 100 ? "bg-status-green-dot" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
      <span className="tabular text-xs whitespace-nowrap text-muted-foreground">
        {filled}/{total}
      </span>
    </div>
  );
}

export function ExpiryCell({ demand }: { demand: Pick<Demand, "status" | "expired_date"> }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={isExpiredActive(demand) ? "text-destructive" : "text-muted-foreground"}>{formatDate(demand.expired_date)}</span>
      {isExpiredActive(demand) && (
        <Pill tone="red" dot={false}>
          Expired
        </Pill>
      )}
    </span>
  );
}


import { useCallback } from "react";
import { usePositions } from "@/api/queries";
import type { Demand, DemandApplicantSummary, DemandPosition } from "@/api/types";
import { parseDate } from "@/lib/format";
import { formatMoney } from "@/lib/format";
import { isUuid } from "@/lib/utils";

/**
 * Position label for a demand position, never a raw id (spec F4: the old list showed "N/A").
 * Order: label from the API, then the positions catalog, then a neutral word.
 */
export function useDemandPositionLabel() {
  const { data } = usePositions();
  return useCallback(
    (p?: Pick<DemandPosition, "position_id" | "position_label"> | null) => {
      if (!p) return "Position";
      if (p.position_label && p.position_label !== "N/A") return p.position_label;
      const hit = data?.positions.find((x) => x.id === p.position_id || x.label === p.position_id);
      if (hit) return hit.label;
      return p.position_id && !isUuid(p.position_id) && p.position_id !== "N/A" ? p.position_id : "Position";
    },
    [data],
  );
}

export const totalSeats = (d: Pick<Demand, "positions">) => d.positions.reduce((n, p) => n + (p.open_positions ?? 0), 0);

/** Seats filled = applicants with selection SELECTED (spec 6.6, "selected / seats"). */
export const filledSeats = (applicants?: DemandApplicantSummary[]) => (applicants ?? []).filter((a) => a.selection === "SELECTED" && !a.cancelled).length;

export function salaryRange(positions: DemandPosition[]) {
  const withSalary = positions.filter((p) => p.salary != null && p.salary > 0);
  if (!withSalary.length) return null;
  const currencies = new Set(withSalary.map((p) => p.currency ?? ""));
  const min = Math.min(...withSalary.map((p) => p.salary!));
  const max = Math.max(...withSalary.map((p) => p.salary!));
  if (currencies.size > 1) return withSalary.map((p) => formatMoney(p.salary, p.currency)).join(", ");
  const cur = withSalary[0].currency;
  return min === max ? formatMoney(min, cur) : `${formatMoney(min, cur)} to ${formatMoney(max, cur)}`;
}

/** F15: an ACTIVE demand whose expiry date is in the past shows a red "Expired" badge. */
export function isExpiredActive(d: Pick<Demand, "status" | "expired_date">) {
  if (d.status !== "ACTIVE") return false;
  const e = parseDate(d.expired_date);
  if (!e) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return e < today;
}

export function positionSummary(p: DemandPosition, label: string) {
  return [label, p.open_positions ? `× ${p.open_positions}` : null, p.salary ? formatMoney(p.salary, p.currency) : null].filter(Boolean).join("  ·  ");
}

export const GENDER_OPTIONS = [
  { value: "ANY", label: "Any" },
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
];

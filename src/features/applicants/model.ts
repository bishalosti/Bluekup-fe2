import { useCallback } from "react";
import { differenceInCalendarDays } from "date-fns";
import { usePositions } from "@/api/queries";
import type { ApplicantDemand, ApplicantPersonal } from "@/api/types";
import { parseDate } from "@/lib/format";
import { NATIONALITY_LABELS } from "@/lib/status";
import { humanize } from "@/lib/utils";

export function fullName(p?: Pick<Partial<ApplicantPersonal>, "first_name" | "middle_name" | "last_name"> | null) {
  if (!p) return "";
  return [p.first_name, p.middle_name, p.last_name].filter((x) => x && x.trim()).join(" ");
}

/** Applicants with no agency belong to head office (Admin or Super Agency created them). */
export const agencyLabel = (name?: string | null) => (name && name !== "N/A" ? name : "Head office");

export function nationalityLabel(n?: string | null) {
  if (!n || n === "N/A") return "—";
  const m = NATIONALITY_LABELS[n.toUpperCase()];
  return m ? `${m.flag} ${m.label}` : humanize(n);
}

/** Position values are codes in the API; show the catalog label (spec B12). */
export function usePositionLabel() {
  const { data } = usePositions();
  return useCallback(
    (value?: string | null) => {
      if (!value || value === "N/A") return "—";
      return data?.positions.find((p) => p.id === value || p.label === value)?.label ?? value;
    },
    [data],
  );
}

/**
 * The demand application shown by default: the one still in play (Processing or Selected),
 * otherwise the most recent.
 */
export function currentDemand(demands?: ApplicantDemand[]) {
  if (!demands?.length) return undefined;
  return (
    [...demands].reverse().find((d) => d.selection === "SELECTED" || d.selection === "PROCESSING") ??
    demands[demands.length - 1]
  );
}

export type ExpiryState = "valid" | "expiring" | "expired" | "unknown";

/** Passport and document expiry. Passports warn under 6 months (spec 6.5), documents under 30 days. */
export function expiryState(date?: string | null, warnDays = 182): ExpiryState {
  const d = parseDate(date);
  if (!d) return "unknown";
  const days = differenceInCalendarDays(d, new Date());
  if (days < 0) return "expired";
  if (days <= warnDays) return "expiring";
  return "valid";
}

export const GENDERS = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "OTHER", label: "Other" },
];

export const genderLabel = (g?: string | null) => GENDERS.find((x) => x.value === g?.toUpperCase())?.label ?? (g ? humanize(g) : "—");

/** CSV with a BOM so Excel opens Nepali names correctly. */
export function toCsv(rows: Record<string, unknown>[], columns: { key: string; label: string }[]) {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => esc(c.label)).join(","), ...rows.map((r) => columns.map((c) => esc(r[c.key])).join(","))];
  return "﻿" + lines.join("\n");
}

export function downloadFile(content: BlobPart, fileName: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

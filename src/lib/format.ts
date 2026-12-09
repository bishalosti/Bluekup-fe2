import { differenceInYears, format, isValid, parseISO } from "date-fns";

/** Parses YYYY-MM-DD or ISO datetime; returns null for empty/invalid values. */
export function parseDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isValid(value) ? value : null;
  const d = parseISO(value);
  return isValid(d) ? d : null;
}

/** "12 Jan 2026" (spec 2.1: readable dates). Returns an em dash for empty values. */
export function formatDate(value?: string | Date | null, fallback = "—") {
  const d = parseDate(value);
  return d ? format(d, "d MMM yyyy") : fallback;
}

/** "12 Jan 2026, 14:05" */
export function formatDateTime(value?: string | Date | null, fallback = "—") {
  const d = parseDate(value);
  return d ? format(d, "d MMM yyyy, HH:mm") : fallback;
}

/** API date format YYYY-MM-DD. */
export function toApiDate(d: Date) {
  return format(d, "yyyy-MM-dd");
}

export function ageFrom(dob?: string | null) {
  const d = parseDate(dob);
  return d ? differenceInYears(new Date(), d) : null;
}

const numberFmt = new Intl.NumberFormat("en-IN");
export const formatNumber = (n?: number | null) => (n == null ? "—" : numberFmt.format(n));

export function formatMoney(amount?: number | null, currency?: string | null) {
  if (amount == null) return "—";
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${numberFmt.format(amount)} ${currency ?? ""}`.trim();
  }
}

/** Display a value or an em dash; hides the API's "N/A" placeholders. */
export function display(value?: string | number | null) {
  if (value == null || value === "" || value === "N/A") return "—";
  return String(value);
}

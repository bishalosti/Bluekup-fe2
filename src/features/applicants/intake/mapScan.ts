import { format, isValid, parse, parseISO } from "date-fns";
import type { ScanResult } from "@/api/types";
import type { IntakeValues } from "./schema";

const NATIONALITY_BY_TEXT: Record<string, string> = {
  NPL: "NEPALESE",
  NEPAL: "NEPALESE",
  NEPALI: "NEPALESE",
  NEPALESE: "NEPALESE",
  IND: "INDIAN",
  INDIA: "INDIAN",
  INDIAN: "INDIAN",
  BGD: "BANGLADESHI",
  BANGLADESH: "BANGLADESHI",
  BANGLADESHI: "BANGLADESHI",
  LKA: "SRILANKAN",
  "SRI LANKA": "SRILANKAN",
  SRILANKAN: "SRILANKAN",
  "SRI LANKAN": "SRILANKAN",
};

export function mapNationality(nationality?: string | null, countryCode?: string | null) {
  for (const v of [nationality, countryCode]) {
    const key = v?.trim().toUpperCase();
    if (key && NATIONALITY_BY_TEXT[key]) return NATIONALITY_BY_TEXT[key];
  }
  return undefined;
}

const DATE_FORMATS = ["dd/MM/yyyy", "d/M/yyyy", "dd-MM-yyyy", "dd MMM yyyy", "d MMM yyyy", "dd.MM.yyyy", "yyyy/MM/dd", "ddMMMyyyy"];

/** OCR dates arrive in several formats; returns YYYY-MM-DD or undefined. */
export function normaliseDate(value?: string | null) {
  if (!value) return undefined;
  const v = value.trim();
  const iso = parseISO(v);
  if (isValid(iso)) return format(iso, "yyyy-MM-dd");
  for (const f of DATE_FORMATS) {
    const d = parse(v, f, new Date());
    if (isValid(d) && d.getFullYear() > 1900) return format(d, "yyyy-MM-dd");
  }
  return undefined;
}

const sexToGender = (s?: string | null) => {
  const v = s?.trim().toUpperCase();
  if (v === "M" || v === "MALE") return "MALE";
  if (v === "F" || v === "FEMALE") return "FEMALE";
  if (v) return "OTHER";
  return undefined;
};

/** Maps a /scan result to intake fields. Returns the values and the names that were filled. */
export function mapScan(scan: ScanResult): { values: Partial<IntakeValues>; fields: (keyof IntakeValues)[] } {
  const candidate: Partial<IntakeValues> = {
    pp_number: scan.pp_number?.trim().toUpperCase(),
    first_name: scan.given_name?.trim(),
    last_name: scan.family_name?.trim(),
    nationality: mapNationality(scan.nationality, scan.country_code),
    country_code: scan.country_code?.trim(),
    gender: sexToGender(scan.sex),
    date_of_birth: normaliseDate(scan.date_of_birth),
    place_of_birth: scan.place_of_birth?.trim(),
    pp_type: scan.pp_type?.trim(),
    pp_place_of_issue: scan.pp_place_of_issue?.trim(),
    pp_issue_date: normaliseDate(scan.pp_date_of_issue),
    pp_expiration_date: normaliseDate(scan.pp_date_of_expiry),
    father_name: scan.father_name?.trim(),
    mother_name: scan.mother_name?.trim(),
    spouse_name: scan.spouse_name?.trim(),
    address: scan.address?.trim(),
    local_address: scan.local_address?.trim(),
  };
  const values: Partial<IntakeValues> = {};
  const fields: (keyof IntakeValues)[] = [];
  for (const [k, v] of Object.entries(candidate)) {
    if (v) {
      (values as Record<string, unknown>)[k] = v;
      fields.push(k as keyof IntakeValues);
    }
  }
  return { values, fields };
}

/** Extracts a passport number from a duplicate-passport error message, if present. */
export function passportFromMessage(message: string) {
  return /\b([A-Z]{0,3}\d{5,12}[A-Z0-9]?)\b/.exec(message.toUpperCase())?.[1];
}

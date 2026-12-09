import { differenceInCalendarDays } from "date-fns";
import type { Manpower } from "@/api/types";
import type { Tone } from "@/lib/status";
import { parseDate } from "@/lib/format";

/** Subscription state computed from `subscription_end_date` (spec 6.14). */
export type SubStatus = "active" | "expiring" | "expired" | "none";

export const EXPIRING_DAYS = 30;

export function subscriptionOf(t: Pick<Manpower, "subscription_end_date"> | null | undefined, today = new Date()) {
  const end = parseDate(t?.subscription_end_date);
  if (!end) return { status: "none" as SubStatus, end: null, daysLeft: null };
  const daysLeft = differenceInCalendarDays(end, today);
  // The API rejects requests once the end date is in the past (SRS 2.2); the end date itself is still usable.
  const status: SubStatus = daysLeft < 0 ? "expired" : daysLeft <= EXPIRING_DAYS ? "expiring" : "active";
  return { status, end, daysLeft };
}

export const SUB_LABEL: Record<SubStatus, string> = { active: "Active", expiring: "Expiring", expired: "Expired", none: "No subscription" };
export const SUB_TONE: Record<SubStatus, Tone> = { active: "green", expiring: "amber", expired: "red", none: "grey" };

export function daysLeftText(daysLeft: number | null) {
  if (daysLeft == null) return "No end date set";
  if (daysLeft < 0) return `Expired ${-daysLeft} ${-daysLeft === 1 ? "day" : "days"} ago`;
  if (daysLeft === 0) return "Ends today";
  return `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
}

/** Sample values for CV template previews. Placeholders look like {name}. */
export const CV_SAMPLE: Record<string, string> = {
  name: "Sunita Tamang",
  first_name: "Sunita",
  last_name: "Tamang",
  pp_number: "PA1234567",
  nationality: "Nepali",
  position: "Hotel Housekeeper",
  gender: "Female",
  dob: "12 Mar 1996",
  age: "30",
  phone: "+977 980-1234567",
  email: "sunita@example.com",
  address: "Pokhara, Kaski",
  religion: "Buddhist",
  marital_status: "Married",
  height: "158 cm",
  weight: "52 kg",
  education: "+2 (Higher Secondary)",
  experience: "3 years, Hotel Annapurna, Housekeeping",
  languages: "Nepali, English, Hindi",
};

/** Fills {placeholder} tokens with sample data; unknown tokens are shown highlighted so authors spot typos. */
export function fillSample(template: string) {
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in CV_SAMPLE ? CV_SAMPLE[k] : `<mark title="Unknown placeholder" style="background:#fde68a">${m}</mark>`,
  );
}

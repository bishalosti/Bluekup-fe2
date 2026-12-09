import { z } from "zod";
import { differenceInYears } from "date-fns";
import { isE164Phone } from "@/components/shared/PhoneInput";
import { parseDate } from "@/lib/format";

/**
 * Intake validation (spec 6.4). Required fields follow the spec's proposed list, pending business sign-off (Q3).
 */
const opt = z.string().trim().optional().or(z.literal(""));
const reqText = (msg: string) => z.string().trim().min(1, msg);
const reqDate = (msg: string) => z.string().min(1, msg).nullable().refine((v) => Boolean(v), msg);

const numberIn = (min: number, max: number, unit: string) =>
  opt.refine((v) => {
    if (!v) return true;
    const n = Number(v);
    return Number.isFinite(n) && n >= min && n <= max;
  }, `Enter a value from ${min} to ${max} ${unit}`);

export const intakeSchema = z
  .object({
    // Passport
    pp_number: z
      .string()
      .trim()
      .min(1, "Enter the passport number")
      .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
      .refine((v) => /^[A-Z0-9]{5,15}$/.test(v), "Use letters and numbers only (5 to 15 characters)"),
    pp_type: opt,
    pp_issue_date: reqDate("Enter the issue date"),
    pp_expiration_date: reqDate("Enter the expiry date"),
    pp_place_of_issue: opt,
    pp_file_no: opt,
    pp_mrz_code: opt,
    country_code: opt,

    // Personal
    first_name: reqText("Enter the first name"),
    middle_name: opt,
    last_name: reqText("Enter the last name"),
    date_of_birth: reqDate("Enter the date of birth"),
    place_of_birth: opt,
    gender: reqText("Choose a gender"),
    nationality: reqText("Choose a nationality"),
    marital_status: opt,
    father_name: opt,
    mother_name: opt,
    spouse_name: opt,
    height: numberIn(3, 8, "ft"),
    weight: numberIn(30, 200, "kg"),

    // Contact
    phone_primary: z.string().min(1, "Enter a phone number").refine(isE164Phone, "Enter a valid phone number"),
    phone_secondary: opt.refine((v) => isE164Phone(v), "Enter a valid phone number"),
    email: opt.refine((v) => !v || z.email().safeParse(v).success, "Enter a valid email address"),
    address: opt,
    local_address: opt,

    // Work preferences
    preferred_position: opt.nullable(),
    preferred_country: opt.nullable(),
    applicant_category: opt,
    trade: opt,
    referenced_by: opt,
    link1: opt,
    link2: opt,
    remarks: opt,

    languages: z.array(z.string()),
    educations: z.array(z.object({ school: opt, level: opt, year: opt })),
    work_experiences: z.array(z.object({ company: opt, position: opt, start_date: opt.nullable(), end_date: opt.nullable(), country: opt.nullable() })),

    // Optional: add to demand now
    demand_id: opt.nullable(),
    demand_position_id: opt.nullable(),
  })
  .superRefine((v, ctx) => {
    const issue = parseDate(v.pp_issue_date);
    const expiry = parseDate(v.pp_expiration_date);
    if (issue && expiry && expiry <= issue) {
      ctx.addIssue({ code: "custom", path: ["pp_expiration_date"], message: "Expiry must be after the issue date" });
    }
    const dob = parseDate(v.date_of_birth);
    if (dob && dob > new Date()) ctx.addIssue({ code: "custom", path: ["date_of_birth"], message: "Date of birth cannot be in the future" });
    if (dob && issue && issue < dob) ctx.addIssue({ code: "custom", path: ["pp_issue_date"], message: "Issue date is before the date of birth" });
    if (v.demand_id) {
      if (!v.demand_position_id) ctx.addIssue({ code: "custom", path: ["demand_position_id"], message: "Choose the position" });
      if (expiry && expiry <= new Date()) {
        ctx.addIssue({ code: "custom", path: ["demand_id"], message: "The passport has expired, so the applicant cannot be added to a demand" });
      }
    }
  });

export type IntakeValues = z.input<typeof intakeSchema>;
export type IntakeOutput = z.output<typeof intakeSchema>;

export const emptyIntake = (referencedBy = ""): IntakeValues => ({
  pp_number: "",
  pp_type: "",
  pp_issue_date: null,
  pp_expiration_date: null,
  pp_place_of_issue: "",
  pp_file_no: "",
  pp_mrz_code: "",
  country_code: "",
  first_name: "",
  middle_name: "",
  last_name: "",
  date_of_birth: null,
  place_of_birth: "",
  gender: "",
  nationality: "",
  marital_status: "",
  father_name: "",
  mother_name: "",
  spouse_name: "",
  height: "",
  weight: "",
  phone_primary: "",
  phone_secondary: "",
  email: "",
  address: "",
  local_address: "",
  preferred_position: null,
  preferred_country: null,
  applicant_category: "",
  trade: "",
  referenced_by: referencedBy,
  link1: "",
  link2: "",
  remarks: "",
  languages: [],
  educations: [],
  work_experiences: [],
  demand_id: null,
  demand_position_id: null,
});

/** Age outside 18 to 60 warns but does not block (spec 6.4). */
export function ageWarning(dob?: string | null) {
  const d = parseDate(dob);
  if (!d) return null;
  const age = differenceInYears(new Date(), d);
  if (age < 18) return `Age ${age}: under 18. Check the date of birth.`;
  if (age > 60) return `Age ${age}: over 60. Check the date of birth.`;
  return null;
}

/** Required fields shown in the sticky summary checklist. */
export const REQUIRED: { name: keyof IntakeValues; label: string }[] = [
  { name: "pp_number", label: "Passport no" },
  { name: "first_name", label: "First name" },
  { name: "last_name", label: "Last name" },
  { name: "date_of_birth", label: "Date of birth" },
  { name: "gender", label: "Gender" },
  { name: "nationality", label: "Nationality" },
  { name: "pp_issue_date", label: "Passport issue date" },
  { name: "pp_expiration_date", label: "Passport expiry date" },
  { name: "phone_primary", label: "Primary phone" },
];

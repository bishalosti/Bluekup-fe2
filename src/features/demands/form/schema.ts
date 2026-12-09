import { z } from "zod";
import type { Demand } from "@/api/types";
import { parseDate } from "@/lib/format";

const optionalInt = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), `${label}: enter a whole number from ${min} to ${max}`);

export const positionSchema = z
  .object({
    demand_position_id: z.string().optional(),
    position_id: z.string().min(1, "Choose a position"),
    open_positions: z
      .string()
      .trim()
      .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 10000, "Enter the number of seats"),
    salary: optionalInt("Salary", 0, 100_000_000),
    currency: z.string().optional(),
    period_in_months: optionalInt("Period", 1, 120),
    gender: z.string(),
    min_age: optionalInt("Min age", 16, 80),
    max_age: optionalInt("Max age", 16, 80),
  })
  .superRefine((p, ctx) => {
    if (p.min_age && p.max_age && Number(p.min_age) > Number(p.max_age))
      ctx.addIssue({ code: "custom", path: ["max_age"], message: "Max age must be at least the min age" });
    if (p.salary && !p.currency) ctx.addIssue({ code: "custom", path: ["currency"], message: "Choose the currency" });
  });

export const demandSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a title").max(200),
    company_id: z.string().min(1, "Choose the company"),
    country: z.string().min(1, "Choose the country"),
    status: z.enum(["ACTIVE", "COMPLETED", "CANCELLED"]),
    received_date: z.string().nullable(),
    expired_date: z.string().nullable(),
    category: z.string().trim(),
    working_hours: optionalInt("Working hours", 1, 24),
    work_ref_link: z
      .string()
      .trim()
      .refine((v) => v === "" || /^(https?:\/\/)?[\w-]+(\.[\w-]+)+\S*$/i.test(v), "Enter a valid link"),
    email: z
      .string()
      .trim()
      .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address"),
    description: z.string(),
    requirements: z.string(),
    benefits: z.string(),
    remarks: z.string(),
    agencies: z.array(z.string()),
    positions: z.array(positionSchema),
    /** Positions are validated only when this user may manage them. */
    managePositions: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const r = parseDate(v.received_date);
    const e = parseDate(v.expired_date);
    if (r && e && e < r) ctx.addIssue({ code: "custom", path: ["expired_date"], message: "Expiry must be on or after the received date" });
    if (v.managePositions && v.positions.length === 0) ctx.addIssue({ code: "custom", path: ["positions"], message: "Add at least one position" });
  });

export type DemandFormValues = z.input<typeof demandSchema>;
export type PositionFormValues = z.input<typeof positionSchema>;

const s = (v?: string | number | null) => (v == null ? "" : String(v));

export const blankPosition = (): PositionFormValues => ({
  position_id: "",
  open_positions: "",
  salary: "",
  currency: "",
  period_in_months: "",
  gender: "ANY",
  min_age: "",
  max_age: "",
});

export function toFormValues(d: Demand | undefined, managePositions: boolean): DemandFormValues {
  return {
    title: s(d?.title),
    company_id: s(d?.company_id),
    country: s(d?.country),
    status: (d?.status as DemandFormValues["status"]) ?? "ACTIVE",
    received_date: d?.received_date ?? (d ? null : new Date().toISOString().slice(0, 10)),
    expired_date: d?.expired_date ?? null,
    category: s(d?.category),
    working_hours: s(d?.working_hours),
    work_ref_link: s(d?.work_ref_link),
    email: s(d?.email),
    description: s(d?.description),
    requirements: s(d?.requirements),
    benefits: s(d?.benefits),
    remarks: s(d?.remarks),
    agencies: d?.agencies ?? [],
    positions: d
      ? d.positions.map((p) => ({
          demand_position_id: p.demand_position_id,
          position_id: p.position_id,
          open_positions: s(p.open_positions),
          salary: s(p.salary),
          currency: s(p.currency),
          period_in_months: s(p.period_in_months),
          gender: p.gender ? p.gender.toUpperCase() : "ANY",
          min_age: s(p.min_age),
          max_age: s(p.max_age),
        }))
      : [blankPosition()],
    managePositions,
  };
}

const num = (v: string) => (v.trim() === "" ? null : Number(v));
const str = (v: string) => (v.trim() === "" ? null : v.trim());

export function toDemandFields(v: DemandFormValues, opts: { includeAgencies: boolean }) {
  return {
    title: v.title.trim(),
    company_id: v.company_id,
    country: v.country,
    status: v.status,
    received_date: v.received_date || null,
    expired_date: v.expired_date || null,
    category: str(v.category),
    working_hours: num(v.working_hours),
    work_ref_link: str(v.work_ref_link),
    email: str(v.email),
    description: str(v.description),
    requirements: str(v.requirements),
    benefits: str(v.benefits),
    remarks: str(v.remarks),
    ...(opts.includeAgencies ? { agencies: v.agencies } : {}),
  };
}

export function toPositionInputs(v: DemandFormValues) {
  return v.positions.map((p) => ({
    demand_position_id: p.demand_position_id,
    position_id: p.position_id,
    open_positions: Number(p.open_positions),
    salary: num(p.salary),
    currency: str(p.currency ?? ""),
    period_in_months: num(p.period_in_months),
    // "Any" is sent as no restriction.
    gender: p.gender === "ANY" ? null : p.gender,
    min_age: num(p.min_age),
    max_age: num(p.max_age),
  }));
}

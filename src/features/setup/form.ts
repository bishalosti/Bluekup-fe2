import { toast } from "sonner";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { isApiError } from "@/api/client";
import { isE164Phone } from "@/components/shared/PhoneInput";

/** Shared form pieces for the setup and platform pages (spec 6.13, 6.14, 6.15). */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const text = z.string().trim();
export const required = (label: string) => z.string().trim().min(1, `${label} is required`);
export const email = z.string().trim().refine((v) => !v || EMAIL.test(v), "Enter a valid email address");
export const requiredEmail = (label = "Email") => required(label).refine((v) => EMAIL.test(v), "Enter a valid email address");
export const phone = z.string().refine((v) => isE164Phone(v), "Enter a valid phone number");
export const website = z
  .string()
  .trim()
  .refine((v) => !v || /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(v), "Enter a valid website, e.g. example.com");

/** "example.com" becomes "https://example.com". */
export const normaliseUrl = (v: string) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v);

const blank = (v: unknown) => v == null || v === "";

/** Create body: empty optional fields are left out. */
export function compact<T extends Record<string, unknown>>(values: T): Partial<T> {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => !blank(v))) as Partial<T>;
}

/**
 * PATCH body: only fields that changed. A cleared field is sent as "" so the API clears it
 * (it treats a missing field as "no change").
 */
export function changed<T extends Record<string, unknown>>(before: Partial<Record<keyof T, unknown>> | undefined, after: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(after)) {
    const prev = before?.[k as keyof T];
    if (blank(prev) && blank(v)) continue;
    if (prev !== v) out[k] = v ?? "";
  }
  return out as Partial<T>;
}

/**
 * Shows a failed save where it belongs (spec 8): a 400 naming a field goes inline on that field,
 * anything else becomes a toast. Use with `meta: { silentError: true }` on the mutation.
 * `aliases` maps API field names to form field names (e.g. phone_number to phone).
 */
export function showSaveError<F extends FieldValues>(form: UseFormReturn<F>, error: unknown, aliases: Record<string, Path<F>> = {}) {
  if (isApiError(error) && error.field) {
    const name = (aliases[error.field] ?? error.field) as Path<F>;
    if (name in form.getValues()) {
      const rest = error.message.replace(/^.*?'[\w.]+'\s*[—:-]?\s*/, "");
      form.setError(name, { message: rest ? rest[0].toUpperCase() + rest.slice(1) : error.message }, { shouldFocus: true });
      return;
    }
  }
  toast.error(isApiError(error) ? error.message : "Could not save. Try again.");
}

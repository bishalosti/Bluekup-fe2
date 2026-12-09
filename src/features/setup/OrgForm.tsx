import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import type { Agency, Company } from "@/api/types";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/shared/Field";
import { FormDrawer } from "@/components/shared/FormDrawer";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { CountrySelect } from "@/components/shared/Selects";
import { findCountry } from "@/lib/countries";
import { changed, compact, email, normaliseUrl, phone, required, showSaveError, text, website } from "./form";

/**
 * Create / edit drawer for a company or an agency (spec 6.13). Same contact fields; a company adds
 * industry and remarks, an agency a description. Edits send only the fields that changed.
 */
export type OrgKind = "company" | "agency";

const schema = z.object({
  name: required("Name"),
  country: required("Country"),
  email,
  phone,
  website,
  address: text,
  industry: text,
  remarks: text,
  description: text,
});
type Values = z.infer<typeof schema>;

type CompanyIn = Company & { industry?: string | null };

function toValues(kind: OrgKind, org?: CompanyIn | Agency | null): Values {
  const c = org as (CompanyIn & Agency) | undefined;
  return {
    name: c?.name ?? "",
    // Stored as an ISO code; older records may hold a country name.
    country: findCountry(c?.country)?.code ?? c?.country ?? "",
    email: c?.email ?? "",
    phone: c?.phone ?? "",
    website: c?.website ?? "",
    address: c?.address ?? "",
    industry: kind === "company" ? (c?.industry ?? "") : "",
    remarks: kind === "company" ? (c?.remarks ?? "") : "",
    description: kind === "agency" ? (c?.description ?? "") : "",
  };
}

function toBody(kind: OrgKind, v: Values) {
  const base = { name: v.name, country: v.country, email: v.email, phone: v.phone, website: normaliseUrl(v.website), address: v.address };
  return kind === "company" ? { ...base, industry: v.industry, remarks: v.remarks } : { ...base, description: v.description };
}

export function OrgFormDrawer({
  kind,
  open,
  onOpenChange,
  org,
}: {
  kind: OrgKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  org?: CompanyIn | Agency | null;
}) {
  const qc = useQueryClient();
  const editing = Boolean(org);
  const noun = kind === "company" ? "company" : "agency";
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(kind, org) });

  useEffect(() => {
    if (open) form.reset(toValues(kind, org));
  }, [open, org, kind, form]);

  const save = useMutation({
    meta: { silentError: true },
    mutationFn: async (v: Values) => {
      const body = toBody(kind, v);
      if (kind === "company") {
        const c = org as Company | undefined;
        return c ? ep.companies.update(c.company_id, changed(toBody(kind, toValues(kind, c)), body)) : ep.companies.create(compact(body) as Omit<Company, "company_id">);
      }
      const a = org as Agency | undefined;
      return a ? ep.agencies.update(a.agency_id, changed(toBody(kind, toValues(kind, a)), body)) : ep.agencies.create(compact(body) as Omit<Agency, "agency_id">);
    },
    onSuccess: (_r, v) => {
      void qc.invalidateQueries({ queryKey: kind === "company" ? keys.companies() : keys.agencies() });
      toast.success(editing ? "Changes saved" : `${v.name} added`);
      onOpenChange(false);
    },
    onError: (e) => showSaveError(form, e),
  });

  const submit = form.handleSubmit((v) => {
    if (editing && !form.formState.isDirty) return onOpenChange(false);
    save.mutate(v);
  });
  const err = form.formState.errors;

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${org?.name || noun}` : `New ${noun}`}
      description={kind === "company" ? "The employer who sends demands." : "A recruiting office that registers applicants."}
      submitLabel={editing ? "Save changes" : `Add ${noun}`}
      onSubmit={submit}
      submitting={save.isPending}
      dirty={form.formState.isDirty}
    >
      <Field label="Name" required error={err.name?.message}>
        <Input autoComplete="organization" {...form.register("name")} />
      </Field>
      <Controller
        control={form.control}
        name="country"
        render={({ field, fieldState }) => (
          <Field label="Country" required error={fieldState.error?.message}>
            <CountrySelect valueMode="code" value={field.value || null} onChange={(v) => field.onChange(v ?? "")} />
          </Field>
        )}
      />
      {kind === "company" && (
        <Field label="Industry" error={err.industry?.message} hint="For example Construction or Hospitality.">
          <Input {...form.register("industry")} />
        </Field>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Email" error={err.email?.message}>
          <Input type="email" autoComplete="email" {...form.register("email")} />
        </Field>
        <Controller
          control={form.control}
          name="phone"
          render={({ field, fieldState }) => (
            <Field label="Phone" error={fieldState.error?.message}>
              <PhoneInput value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
            </Field>
          )}
        />
      </div>
      <Field label="Website" error={err.website?.message}>
        <Input inputMode="url" placeholder="example.com" {...form.register("website")} />
      </Field>
      <Field label="Address" error={err.address?.message}>
        <Textarea rows={2} {...form.register("address")} />
      </Field>
      {kind === "company" ? (
        <Field label="Remarks" error={err.remarks?.message} hint="Internal notes. Not shown to the company.">
          <Textarea rows={3} {...form.register("remarks")} />
        </Field>
      ) : (
        <Field label="Description" error={err.description?.message}>
          <Textarea rows={3} {...form.register("description")} />
        </Field>
      )}
    </FormDrawer>
  );
}

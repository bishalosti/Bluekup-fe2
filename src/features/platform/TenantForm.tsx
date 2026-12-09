import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import type { Manpower } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/shared/Field";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { CountrySelect } from "@/components/shared/Selects";
import { findCountry } from "@/lib/countries";
import { changed, compact, email, normaliseUrl, phone, required, requiredEmail, showSaveError, text, website } from "@/features/setup/form";

/**
 * Tenant (manpower) profile form. Three uses: Super Admin "New tenant" (email, name, phone required,
 * SRS 6.1), Super Admin edit, and Admin editing their own agency profile in Settings (SRS 6.4).
 * Never sends subscription_end_date: subscriptions change only through the subscriptions endpoint.
 */
const base = {
  name: required("Name"),
  country: text,
  address: text,
  website,
  description: text,
  subscription_type: text,
};
const createSchema = z.object({ ...base, email: requiredEmail("Tenant admin email"), phone: phone.refine((v) => Boolean(v), "Phone is required") });
const editSchema = z.object({ ...base, email, phone });
type Values = z.infer<typeof editSchema>;

const toValues = (t?: Manpower | null): Values => ({
  name: t?.name ?? "",
  email: t?.email ?? "",
  phone: t?.phone ?? "",
  country: findCountry(t?.country)?.code ?? t?.country ?? "",
  address: t?.address ?? "",
  website: t?.website ?? "",
  description: t?.description ?? "",
  subscription_type: t?.subscription_type ?? "",
});
const toBody = (v: Values) => ({ ...v, website: normaliseUrl(v.website) });

export function TenantForm({
  tenant,
  showPlan,
  onSaved,
  onCancel,
  submitLabel,
}: {
  /** Omit to create a tenant. */
  tenant?: Manpower | null;
  /** Plan is a Super Admin field. */
  showPlan?: boolean;
  onSaved?: (id: string) => void;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const creating = !tenant;
  const qc = useQueryClient();
  const form = useForm<Values>({ resolver: zodResolver(creating ? createSchema : editSchema), defaultValues: toValues(tenant) });

  useEffect(() => {
    if (tenant && !form.formState.isDirty) form.reset(toValues(tenant));
  }, [tenant, form]);

  const save = useMutation({
    meta: { silentError: true },
    mutationFn: async (v: Values): Promise<string> => {
      const body = toBody(v);
      if (!showPlan) delete (body as Partial<Values>).subscription_type;
      if (creating) return (await ep.manpowers.create(compact(body))).manpower_id;
      const before = toBody(toValues(tenant));
      await ep.manpowers.update(tenant.manpower_id, changed(before, body));
      return tenant.manpower_id;
    },
    onSuccess: (id, v) => {
      void qc.invalidateQueries({ queryKey: keys.tenants() });
      void qc.invalidateQueries({ queryKey: keys.manpower(id) });
      toast.success(creating ? `${v.name} created` : "Changes saved", creating ? { description: `Sign-in details were emailed to ${v.email}.` } : undefined);
      form.reset(v);
      onSaved?.(id);
    },
    onError: (e) => showSaveError(form, e),
  });

  const err = form.formState.errors;
  const submit = form.handleSubmit((v) => (!creating && !form.formState.isDirty ? onSaved?.(tenant.manpower_id) : save.mutate(v)));

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field label="Name" required error={err.name?.message}>
        <Input autoComplete="organization" {...form.register("name")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={creating ? "Tenant admin email" : "Email"} required={creating} error={err.email?.message} hint={creating ? "We create their admin account and email a temporary password." : undefined}>
          <Input type="email" autoComplete="off" {...form.register("email")} />
        </Field>
        <Controller
          control={form.control}
          name="phone"
          render={({ field, fieldState }) => (
            <Field label="Phone" required={creating} error={fieldState.error?.message}>
              <PhoneInput value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
            </Field>
          )}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="country"
          render={({ field, fieldState }) => (
            <Field label="Country" error={fieldState.error?.message}>
              <CountrySelect valueMode="code" clearable value={field.value || null} onChange={(v) => field.onChange(v ?? "")} />
            </Field>
          )}
        />
        <Field label="Website" error={err.website?.message}>
          <Input inputMode="url" placeholder="example.com" {...form.register("website")} />
        </Field>
      </div>
      <Field label="Address" error={err.address?.message}>
        <Textarea rows={2} {...form.register("address")} />
      </Field>
      {showPlan && (
        <Field label="Plan" error={err.subscription_type?.message} hint="Free text until plans are defined (spec Q8).">
          <Input placeholder="e.g. Standard" {...form.register("subscription_type")} />
        </Field>
      )}
      {!creating && (
        <Field label="Description" error={err.description?.message}>
          <Textarea rows={3} {...form.register("description")} />
        </Field>
      )}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={save.isPending}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!creating && !form.formState.isDirty}>
          {submitLabel ?? (creating ? "Create tenant" : "Save changes")}
        </Button>
      </div>
    </form>
  );
}

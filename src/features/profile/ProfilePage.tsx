import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { Monitor, Moon, Sun } from "lucide-react";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useAgencies, useCompanies, useMe } from "@/api/queries";
import type { User } from "@/api/types";
import { AuthError, changePassword } from "@/auth/cognito";
import { ROLE_LABELS } from "@/auth/permissions";
import { useSession, useSessionUser } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Field } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { ErrorState } from "@/components/shared/States";
import { changed, phone, required, showSaveError } from "@/features/setup/form";
import { useUrlState } from "@/hooks/useUrlState";
import { env } from "@/lib/env";
import { cn } from "@/lib/utils";
import { PasswordInput, PasswordStrength, passwordMeetsPolicy } from "@/pages/auth/PasswordInput";
import { usePrefs, type Density, type ThemePref } from "@/stores/prefs";

const TABS = [
  { id: "general", label: "General" },
  { id: "security", label: "Security" },
  { id: "preferences", label: "Preferences" },
] as const;

/** Profile (spec 6.15): general (from GET /users/me), change password, preferences. All roles. */
export default function ProfilePage() {
  const url = useUrlState();
  const tab = TABS.find((t) => t.id === url.get("tab"))?.id ?? "general";
  const user = useSessionUser();

  return (
    <div className="space-y-5">
      <PageHeader title="Profile" description={user ? `${user.email} · ${ROLE_LABELS[user.role]}` : undefined} />
      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v === "general" ? null : v })}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="general" className="mt-5">
          <General />
        </TabsContent>
        <TabsContent value="security" className="mt-5">
          <Security />
        </TabsContent>
        <TabsContent value="preferences" className="mt-5">
          <Preferences />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------- General ---------- */

const generalSchema = z.object({ name: required("Name"), phone });
type GeneralValues = z.infer<typeof generalSchema>;

function General() {
  const me = useMe();
  const session = useSessionUser();
  const qc = useQueryClient();
  const form = useForm<GeneralValues>({ resolver: zodResolver(generalSchema), defaultValues: { name: "", phone: "" } });
  // Agency / company names from cached reference lists, only for the roles that have one.
  const agencies = useAgencies({ enabled: Boolean(me.data?.agency_id) });
  const companies = useCompanies({ enabled: Boolean(me.data?.company_id) });

  useEffect(() => {
    if (me.data) form.reset({ name: me.data.name ?? "", phone: me.data.phone ?? "" });
  }, [me.data, form]);

  const save = useMutation({
    meta: { silentError: true },
    mutationFn: (v: GeneralValues) => ep.users.updateMe(changed({ name: me.data?.name, phone: me.data?.phone }, v)),
    onSuccess: (_r, v) => {
      qc.setQueryData<User>(keys.me(), (prev) => (prev ? { ...prev, ...v } : prev));
      // Keep the name in the user menu in step without waiting for a new token.
      const user = useSession.getState().user;
      if (user) useSession.setState({ user: { ...user, name: v.name } });
      form.reset(v);
      toast.success("Profile saved");
    },
    onError: (e) => showSaveError(form, e),
  });

  if (me.isLoading)
    return (
      <Card className="max-w-2xl space-y-5 p-6" aria-busy="true">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10 w-2/3" />
      </Card>
    );
  if (me.error) return <ErrorState error={me.error} onRetry={() => me.refetch()} />;

  const role = (me.data?.group as keyof typeof ROLE_LABELS) ?? session?.role;
  const org = me.data?.agency_id
    ? { label: "Agency", value: agencies.data?.find((a) => a.agency_id === me.data!.agency_id)?.name }
    : me.data?.company_id
      ? { label: "Company", value: companies.data?.find((c) => c.company_id === me.data!.company_id)?.name }
      : null;

  return (
    <Card className="max-w-2xl p-5 sm:p-6">
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Name" required error={form.formState.errors.name?.message}>
            <Input autoComplete="name" {...form.register("name")} />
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
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Email" hint="Your sign-in name. Ask an admin to change it.">
            <Input value={me.data?.email ?? session?.email ?? ""} readOnly className="bg-muted" />
          </Field>
          <Field label="Role">
            <Input value={role ? (ROLE_LABELS[role] ?? role) : ""} readOnly className="bg-muted" />
          </Field>
        </div>
        {org && (
          <Field label={org.label}>
            <Input value={org.value ?? "…"} readOnly className="bg-muted" />
          </Field>
        )}
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!form.formState.isDirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ---------- Security ---------- */

const passwordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password"),
    next: z.string().refine(passwordMeetsPolicy, "Password does not meet the requirements"),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "Passwords do not match" })
  .refine((v) => v.next !== v.current, { path: ["next"], message: "Choose a password different from the current one" });
type PasswordValues = z.infer<typeof passwordSchema>;

function Security() {
  const form = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema), defaultValues: { current: "", next: "", confirm: "" } });
  const [busy, setBusy] = useState(false);
  const err = form.formState.errors;

  const submit = form.handleSubmit(async (v) => {
    if (env.previewMode) {
      toast.info("Preview mode: passwords are not changed.");
      return form.reset();
    }
    setBusy(true);
    try {
      await changePassword(v.current, v.next);
      form.reset();
      toast.success("Password changed", { description: "Use the new password next time you sign in." });
    } catch (e) {
      const code = e instanceof AuthError ? e.code : "";
      if (code === "NotAuthorizedException") form.setError("current", { message: "Current password is incorrect" }, { shouldFocus: true });
      else if (code === "InvalidPasswordException") form.setError("next", { message: (e as Error).message }, { shouldFocus: true });
      else toast.error(e instanceof Error ? e.message : "Could not change the password. Try again.");
    } finally {
      setBusy(false);
    }
  });

  return (
    <Card className="max-w-md p-5 sm:p-6">
      <h2 className="text-[15px] font-semibold">Change password</h2>
      <p className="mb-5 text-sm text-muted-foreground">You stay signed in on this device.</p>
      <form onSubmit={submit} noValidate className="space-y-5">
        {/* Hidden username helps password managers pair the new password with the account. */}
        <input type="email" autoComplete="username" value={useSessionUser()?.email ?? ""} readOnly hidden />
        <Field label="Current password" required error={err.current?.message}>
          <PasswordInput autoComplete="current-password" {...form.register("current")} />
        </Field>
        <Field label="New password" required error={err.next?.message}>
          <PasswordInput autoComplete="new-password" {...form.register("next")} />
        </Field>
        <PasswordStrength value={form.watch("next")} />
        <Field label="Confirm new password" required error={err.confirm?.message}>
          <PasswordInput autoComplete="new-password" {...form.register("confirm")} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={busy}>
            Change password
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ---------- Preferences ---------- */

function Segmented<V extends string | number>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string; icon?: React.ReactNode }[]; onChange: (v: V) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-[var(--radius-control)] bg-muted p-1">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[calc(var(--radius-control)-2px)] px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring [&_svg]:size-4",
              value === o.value ? "bg-card font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.icon}
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Preferences() {
  const { theme, density, rowsPerPage, setTheme, setDensity, setRowsPerPage } = usePrefs();
  return (
    <Card className="max-w-2xl space-y-6 p-5 sm:p-6">
      <div>
        <h2 className="text-[15px] font-semibold">Preferences</h2>
        <p className="text-sm text-muted-foreground">Saved on this device.</p>
      </div>
      <Segmented<ThemePref>
        label="Theme"
        value={theme}
        onChange={setTheme}
        options={[
          { value: "light", label: "Light", icon: <Sun /> },
          { value: "dark", label: "Dark", icon: <Moon /> },
          { value: "system", label: "System", icon: <Monitor /> },
        ]}
      />
      <Segmented<Density>
        label="Density"
        value={density}
        onChange={setDensity}
        options={[
          { value: "comfortable", label: "Comfortable" },
          { value: "compact", label: "Compact" },
        ]}
      />
      <Segmented<25 | 50 | 100>
        label="Default rows per page"
        value={rowsPerPage}
        onChange={setRowsPerPage}
        options={[
          { value: 25, label: "25" },
          { value: 50, label: "50" },
          { value: 100, label: "100" },
        ]}
      />
    </Card>
  );
}

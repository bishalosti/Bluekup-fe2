import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { Plus, UserX, Users } from "lucide-react";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useAgencies, useCompanies, useUsers } from "@/api/queries";
import type { User } from "@/api/types";
import { ROLE_LABELS } from "@/auth/permissions";
import { useSessionUser } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { Field } from "@/components/shared/Field";
import { FilterBar } from "@/components/shared/FilterBar";
import { FormDrawer } from "@/components/shared/FormDrawer";
import { PageHeader } from "@/components/shared/PageHeader";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { Pill } from "@/components/shared/Pills";
import { AgencySelect, CompanySelect, EnumSelect } from "@/components/shared/Selects";
import { EmptyState, NoResults } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { display } from "@/lib/format";
import { changed, phone, requiredEmail, showSaveError, text } from "./form";
import { ContactCell, RowMenu, matchesSearch, plural } from "./orgs";

/** Users (spec 6.13), Admin only. Invite, edit role / name / phone, disable. */

const GROUPS = ["admin", "super_agency", "agency", "company"] as const;
type Group = (typeof GROUPS)[number];
const GROUP_OPTIONS = GROUPS.map((g) => ({ value: g, label: ROLE_LABELS[g] }));
const roleLabel = (g: string) => ROLE_LABELS[g as Group] ?? g;

const schema = z
  .object({
    name: text.min(1, "Name is required"),
    email: requiredEmail(),
    phone,
    group: z.enum(GROUPS, { message: "Choose a role" }),
    agency_id: z.string(),
    company_id: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.group === "agency" && !v.agency_id) ctx.addIssue({ code: "custom", path: ["agency_id"], message: "Choose the agency this user works for" });
    if (v.group === "company" && !v.company_id) ctx.addIssue({ code: "custom", path: ["company_id"], message: "Choose the company this user belongs to" });
  });
type Values = z.infer<typeof schema>;

const toValues = (u?: User | null): Values => ({
  name: u?.name ?? "",
  email: u?.email ?? "",
  phone: u?.phone ?? "",
  group: (GROUPS as readonly string[]).includes(u?.group ?? "") ? (u!.group as Group) : ("" as Group),
  agency_id: u?.agency_id ?? "",
  company_id: u?.company_id ?? "",
});

export default function UsersPage() {
  const url = useUrlState();
  const q = url.get("q");
  const roleFilter = url.get("role");
  const agencyFilter = url.get("agency");
  const showDisabled = url.getBool("disabled");
  const me = useSessionUser();
  const users = useUsers();
  const agencies = useAgencies();
  const companies = useCompanies();
  const [editing, setEditing] = useState<User | null | undefined>(undefined);
  const [disabling, setDisabling] = useState<User | null>(null);
  const qc = useQueryClient();

  const agencyName = useMemo(() => new Map((agencies.data ?? []).map((a) => [a.agency_id, a.name ?? ""])), [agencies.data]);
  const companyName = useMemo(() => new Map((companies.data ?? []).map((c) => [c.company_id, c.name ?? ""])), [companies.data]);
  const orgOf = (u: User) => (u.agency_id ? agencyName.get(u.agency_id) : u.company_id ? companyName.get(u.company_id) : "") || "";

  const rows = useMemo(
    () =>
      (users.data ?? []).filter(
        (u) =>
          (showDisabled || u.status === "ACTIVE") &&
          (!roleFilter || u.group === roleFilter) &&
          (!agencyFilter || u.agency_id === agencyFilter) &&
          matchesSearch(q, u.name, u.email, u.phone, orgOf(u)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users.data, q, roleFilter, agencyFilter, showDisabled, agencyName, companyName],
  );
  const inactive = (users.data ?? []).filter((u) => u.status !== "ACTIVE").length;

  const disable = useMutation({
    mutationFn: (u: User) => ep.users.disable(u.email),
    onSuccess: (_r, u) => {
      void qc.invalidateQueries({ queryKey: keys.users() });
      toast.success(`${u.name || u.email} can no longer sign in`);
    },
  });

  const columns = useMemo<ColumnDef<User, unknown>[]>(
    () => [
      {
        id: "name",
        accessorFn: (u) => u.name || u.email,
        header: "Name",
        meta: { pinned: true },
        cell: ({ row: { original: u } }) => (
          <span className="font-medium">
            {display(u.name)}
            {u.email === me?.email && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>}
          </span>
        ),
      },
      { id: "email", accessorFn: (u) => u.email, header: "Email", cell: ({ row: { original: u } }) => <ContactCell email={u.email} /> },
      { id: "role", accessorFn: (u) => roleLabel(u.group), header: "Role", cell: ({ row: { original: u } }) => roleLabel(u.group) },
      { id: "org", accessorFn: (u) => orgOf(u), header: "Agency or company", cell: ({ row: { original: u } }) => display(orgOf(u)) },
      { id: "phone", accessorFn: (u) => u.phone ?? "", header: "Phone", enableSorting: false, cell: ({ row: { original: u } }) => <ContactCell phone={u.phone} /> },
      {
        id: "status",
        accessorFn: (u) => u.status,
        header: "Status",
        cell: ({ row: { original: u } }) =>
          u.status === "ACTIVE" ? (
            <Pill tone="green" dot>
              Active
            </Pill>
          ) : (
            <Pill tone="grey" dot>
              Disabled
            </Pill>
          ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        enableHiding: false,
        size: 48,
        cell: ({ row: { original: u } }) => (
          <RowMenu
            label={u.name || u.email}
            onEdit={() => setEditing(u)}
            destructive={u.status === "ACTIVE" && u.email !== me?.email ? { label: "Disable", icon: <UserX />, onSelect: () => setDisabling(u) } : undefined}
          />
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agencyName, companyName, me?.email],
  );

  const filtered = Boolean(q || roleFilter || agencyFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        description="People who can sign in to your agency."
        actions={
          <Button variant="primary" onClick={() => setEditing(null)}>
            <Plus /> Invite user
          </Button>
        }
      />
      <FilterBar
        searchPlaceholder="Search users"
        filters={[
          { key: "role", label: "Role", options: GROUP_OPTIONS },
          { key: "agency", label: "Agency", options: (agencies.data ?? []).map((a) => ({ value: a.agency_id, label: a.name ?? "Agency" })) },
          { type: "toggle", key: "disabled", label: `Show disabled${inactive ? ` (${inactive})` : ""}` },
        ]}
      />
      <DataTable
        id="users"
        columns={columns}
        data={rows}
        getRowId={(u) => u.email}
        isLoading={users.isLoading}
        error={users.error}
        onRetry={() => users.refetch()}
        onRowClick={(u) => setEditing(u)}
        defaultHidden={["phone"]}
        empty={
          filtered ? (
            <NoResults onClear={() => url.clear(["q", "role", "agency", "disabled"])} />
          ) : (
            <EmptyState icon={<Users />} title="No users yet" description="Invite your team, your agencies and your client companies.">
              <Button variant="primary" onClick={() => setEditing(null)}>
                <Plus /> Invite user
              </Button>
            </EmptyState>
          )
        }
        footer={<p className="border-t px-4 py-2.5 text-sm text-muted-foreground">{plural(rows.length, "user")}</p>}
      />
      <UserDrawer user={editing} onClose={() => setEditing(undefined)} isSelf={editing?.email === me?.email} />
      <ConfirmDialog
        open={Boolean(disabling)}
        onOpenChange={(o) => !o && setDisabling(null)}
        title={`Disable ${disabling?.name || disabling?.email}?`}
        description="They can no longer sign in. Their applicants and history stay. The API cannot re-enable a user, so contact Bluekup support to restore access."
        confirmLabel="Disable"
        onConfirm={() => disabling && disable.mutateAsync(disabling)}
      />
    </div>
  );
}

function UserDrawer({ user, onClose, isSelf }: { user: User | null | undefined; onClose: () => void; isSelf: boolean }) {
  const open = user !== undefined;
  const editing = Boolean(user);
  const qc = useQueryClient();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(user) });
  const group = form.watch("group");

  useEffect(() => {
    if (open) form.reset(toValues(user));
  }, [open, user, form]);

  const save = useMutation({
    meta: { silentError: true },
    mutationFn: async (v: Values) => {
      if (!user)
        return ep.users.create({
          email: v.email,
          group: v.group,
          name: v.name,
          ...(v.phone ? { phone_number: v.phone } : {}),
          ...(v.group === "agency" ? { agency_id: v.agency_id } : {}),
          ...(v.group === "company" ? { company_id: v.company_id } : {}),
        });
      const diff = changed({ group: user.group, name: user.name, phone: user.phone }, { group: v.group, name: v.name, phone: v.phone });
      return Object.keys(diff).length ? ep.users.update(user.email, diff) : { message: "" };
    },
    onSuccess: (_r, v) => {
      void qc.invalidateQueries({ queryKey: keys.users() });
      toast.success(editing ? "Changes saved" : `Invitation sent to ${v.email}`, editing ? undefined : { description: "They get an email with a temporary password." });
      onClose();
    },
    onError: (e) => showSaveError(form, e, { phone_number: "phone", user_email: "email" }),
  });

  const submit = form.handleSubmit((v) => {
    if (editing && !form.formState.isDirty) return onClose();
    save.mutate(v);
  });
  const err = form.formState.errors;
  // Agency and company are fixed once the user exists (SRS 10.4). Role changes that would need one are blocked too.
  const lockedOrg = editing;
  const groupOptions = editing
    ? GROUP_OPTIONS.filter((o) => (o.value === "agency" ? Boolean(user?.agency_id) : o.value === "company" ? Boolean(user?.company_id) : !user?.agency_id && !user?.company_id))
    : GROUP_OPTIONS;

  return (
    <FormDrawer
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={editing ? `Edit ${user?.name || user?.email}` : "Invite user"}
      description={editing ? undefined : "They receive an email with a temporary password and set their own on first sign-in."}
      submitLabel={editing ? "Save changes" : "Send invite"}
      onSubmit={submit}
      submitting={save.isPending}
      dirty={form.formState.isDirty}
    >
      <Field label="Name" required error={err.name?.message}>
        <Input autoComplete="off" {...form.register("name")} />
      </Field>
      <Field label="Email" required error={err.email?.message} hint={editing ? "Email is the sign-in name and cannot change." : undefined}>
        <Input type="email" autoComplete="off" readOnly={editing} className={editing ? "bg-muted" : undefined} {...form.register("email")} />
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
      <Controller
        control={form.control}
        name="group"
        render={({ field, fieldState }) => (
          <Field
            label="Role"
            required
            error={fieldState.error?.message}
            hint={isSelf ? "You cannot change your own role." : editing && groupOptions.length === 1 ? "Agency and company users keep their role." : roleHint(field.value)}
          >
            <EnumSelect options={groupOptions} value={field.value || null} disabled={isSelf || groupOptions.length === 1} onChange={(v) => field.onChange(v ?? "")} placeholder="Choose a role" />
          </Field>
        )}
      />
      {group === "agency" && (
        <Controller
          control={form.control}
          name="agency_id"
          render={({ field, fieldState }) => (
            <Field label="Agency" required error={fieldState.error?.message} hint={lockedOrg ? "Fixed once the user is created." : undefined}>
              <AgencySelect value={field.value || null} disabled={lockedOrg} onChange={(v) => field.onChange(v ?? "")} />
            </Field>
          )}
        />
      )}
      {group === "company" && (
        <Controller
          control={form.control}
          name="company_id"
          render={({ field, fieldState }) => (
            <Field label="Company" required error={fieldState.error?.message} hint={lockedOrg ? "Fixed once the user is created." : undefined}>
              <CompanySelect value={field.value || null} disabled={lockedOrg} onChange={(v) => field.onChange(v ?? "")} />
            </Field>
          )}
        />
      )}
    </FormDrawer>
  );
}

function roleHint(g: string) {
  switch (g) {
    case "admin":
      return "Full access, including setup and users.";
    case "super_agency":
      return "Sees every agency's applicants and demands. No setup.";
    case "agency":
      return "Works with their own agency's applicants only.";
    case "company":
      return "Client portal: reviews candidates on their own demands.";
    default:
      return undefined;
  }
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router";
import { Controller, useFieldArray, useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle, Check, CircleDashed, Loader2, Lock, Plus, Trash2, X } from "lucide-react";
import * as ep from "@/api/endpoints";
import { useDemand } from "@/api/queries";
import type { Demand } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/shared/Combobox";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DateField } from "@/components/shared/DateField";
import { Field } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { AgencyMultiSelect, CompanySelect, CountrySelect, CurrencySelect, PositionSelect } from "@/components/shared/Selects";
import { ErrorState } from "@/components/shared/States";
import { DEMAND_STATUS_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { GENDER_OPTIONS, useDemandPositionLabel } from "../model";
import { useSaveDemand, type SaveStep } from "../mutations";
import { blankPosition, demandSchema, toDemandFields, toFormValues, toPositionInputs, type DemandFormValues } from "./schema";

type Form = UseFormReturn<DemandFormValues>;

/** /demands/new and /demands/:demandId/edit (spec 6.7). */
export default function DemandFormPage() {
  const { demandId } = useParams();
  const q = useDemand(demandId);
  if (!demandId) return <DemandForm />;
  if (q.isLoading) return <FormSkeleton />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return <DemandForm demand={q.data} />;
}

function DemandForm({ demand }: { demand?: Demand }) {
  const can = useCan();
  const navigate = useNavigate();
  const editing = Boolean(demand);
  const managePositions = can("demand.positions.manage");
  // Agencies are part of the demand body. Only Admin assigns them (Agency edits fields only, spec 5.2).
  const manageAgencies = can("demand.create");
  const positionLabel = useDemandPositionLabel();

  const form: Form = useForm<DemandFormValues>({
    resolver: zodResolver(demandSchema),
    defaultValues: toFormValues(demand, managePositions),
    mode: "onTouched",
  });

  const [steps, setSteps] = useState<SaveStep[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const savedId = useRef<string | null>(demand?.demand_id ?? null);
  const done = useRef(false);

  const dirty = form.formState.isDirty;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !done.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!done.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = useSaveDemand();

  const submit = form.handleSubmit(
    async (v) => {
      setFormError(null);
      setSaving(true);
      // On a retry after a partial failure, diff against what the server has now.
      const before = savedId.current ? (demand && !steps ? demand : await ep.demands.get(savedId.current).catch(() => demand)) : undefined;
      const res = await save({
        demandId: savedId.current ?? undefined,
        before,
        fields: toDemandFields(v, { includeAgencies: manageAgencies }),
        positions: managePositions ? toPositionInputs(v) : null,
        labelOf: (p) => positionLabel({ position_id: p.position_id, position_label: null }),
        onSteps: setSteps,
        onCreated: (e) => {
          if ("demandId" in e) savedId.current = e.demandId;
          else form.setValue(`positions.${e.index}.demand_position_id`, e.demandPositionId);
        },
      });
      setSaving(false);
      if (res.ok && res.demandId) {
        done.current = true;
        toast.success(editing ? "Changes saved" : `${v.title} created`);
        navigate(`/demands/${res.demandId}`, { replace: !editing });
      }
    },
    () => setFormError("Some details need attention. Check the highlighted fields."),
  );

  const title = form.watch("title");

  return (
    <div className="space-y-6 pb-24 lg:pb-0">
      <PageHeader
        title={editing ? `Edit ${demand?.title || "demand"}` : "New demand"}
        description={editing ? "Changes are saved together, with positions added, updated or removed one by one." : "The demand is created first, then each position is added."}
      />

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"
      >
        <div className="min-w-0 space-y-5">
          <BasicsSection form={form} lockCompany={Boolean(demand) && !manageAgencies} />
          {managePositions ? <PositionsSection form={form} /> : <ReadonlyPositions demand={demand} />}
          <DetailsSection form={form} />
          {manageAgencies ? (
            <Section title="Agencies" description="Agencies that may add applicants to this demand.">
              <Controller
                control={form.control}
                name="agencies"
                render={({ field }) => (
                  <Field label="Assigned agencies" hint="Leave empty to keep it with head office only.">
                    <AgencyMultiSelect value={field.value} onChange={field.onChange} placeholder="Search agencies" />
                  </Field>
                )}
              />
            </Section>
          ) : null}
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Card className="space-y-4 p-5">
            <div>
              <p className="text-xs text-muted-foreground">{editing ? "Editing" : "New demand"}</p>
              <p className="truncate font-semibold">{title || "Untitled demand"}</p>
            </div>
            <Checklist form={form} managePositions={managePositions} />
            {formError && (
              <p role="alert" className="rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
                {formError}
              </p>
            )}
            <div className="hidden flex-col gap-2 lg:flex">
              <Button type="submit" variant="primary" loading={saving}>
                {editing ? "Save changes" : "Create demand"}
              </Button>
              <Button type="button" asChild>
                <Link to={demand ? `/demands/${demand.demand_id}` : "/demands"}>Cancel</Link>
              </Button>
            </div>
          </Card>
        </aside>

        <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
          <Button type="button" className="flex-1" asChild>
            <Link to={demand ? `/demands/${demand.demand_id}` : "/demands"}>Cancel</Link>
          </Button>
          <Button type="submit" variant="primary" className="flex-1" loading={saving}>
            {editing ? "Save changes" : "Create demand"}
          </Button>
        </div>
      </form>

      <SaveProgress
        steps={steps}
        saving={saving}
        onClose={() => setSteps(null)}
        onRetry={() => void submit()}
        openId={savedId.current}
        onOpen={(id) => {
          done.current = true;
          navigate(`/demands/${id}`);
        }}
      />

      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        title="Leave without saving?"
        description="Your changes to this demand will be lost."
        confirmLabel="Leave"
        onConfirm={() => blocker.state === "blocked" && blocker.proceed()}
      />
    </div>
  );
}

/* ---------- Sections ---------- */

function Section({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </Card>
  );
}

const grid = "grid gap-4 sm:grid-cols-2";

function TextField({ form, name, label, required, hint, ...rest }: { form: Form; name: "title" | "category" | "working_hours" | "work_ref_link" | "email"; label: string; required?: boolean; hint?: string } & Omit<React.ComponentProps<"input">, "form" | "name">) {
  const error = form.getFieldState(name, form.formState).error?.message;
  return (
    <Field label={label} required={required} error={error} hint={hint}>
      <Input {...form.register(name)} {...rest} />
    </Field>
  );
}

/** Company is set at creation. Only roles that can create demands (Admin) may move it to another company. */
function BasicsSection({ form, lockCompany }: { form: Form; lockCompany: boolean }) {
  return (
    <Section title="Basics">
      <div className={grid}>
        <div className="sm:col-span-2">
          <TextField form={form} name="title" label="Title" required placeholder="e.g. Gulf Build: Electricians 2026" autoComplete="off" />
        </div>
        <Controller
          control={form.control}
          name="company_id"
          render={({ field, fieldState }) => (
            <Field label="Company" required error={fieldState.error?.message} hint={lockCompany ? "Only Admin can change the company." : undefined}>
              <CompanySelect value={field.value || null} onChange={(v) => field.onChange(v ?? "")} disabled={lockCompany} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="country"
          render={({ field, fieldState }) => (
            <Field label="Country" required error={fieldState.error?.message}>
              <CountrySelect value={field.value || null} onChange={(v) => field.onChange(v ?? "")} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <Field label="Status">
              <Combobox value={field.value} onChange={(v) => v && field.onChange(v)} options={(["ACTIVE", "COMPLETED", "CANCELLED"] as const).map((s) => ({ value: s, label: DEMAND_STATUS_META[s].label }))} />
            </Field>
          )}
        />
        <TextField form={form} name="category" label="Category" placeholder="e.g. Construction" />
        <Controller
          control={form.control}
          name="received_date"
          render={({ field, fieldState }) => (
            <Field label="Received date" error={fieldState.error?.message}>
              <DateField value={field.value} onChange={(v) => field.onChange(v)} onBlur={field.onBlur} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="expired_date"
          render={({ field, fieldState }) => (
            <Field label="Expiry date" error={fieldState.error?.message} hint="On or after the received date.">
              <DateField value={field.value} onChange={(v) => field.onChange(v)} onBlur={field.onBlur} />
            </Field>
          )}
        />
        <TextField form={form} name="working_hours" label="Working hours per day" inputMode="numeric" placeholder="8" />
        <TextField form={form} name="work_ref_link" label="Work reference link" type="url" placeholder="https://" />
        <div className="sm:col-span-2">
          <TextField form={form} name="email" label="Email for CSV" type="email" inputMode="email" hint="The applicants CSV is sent here from the demand page." />
        </div>
      </div>
    </Section>
  );
}

function PositionsSection({ form }: { form: Form }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "positions" });
  const rootError = form.formState.errors.positions?.root?.message ?? form.formState.errors.positions?.message;
  const err = (i: number, k: string) => (form.formState.errors.positions?.[i] as Record<string, { message?: string }> | undefined)?.[k]?.message;

  return (
    <Section
      title="Positions"
      description="At least one. Each is saved as its own row."
      action={
        <Button type="button" size="sm" onClick={() => append(blankPosition())}>
          <Plus /> Add position
        </Button>
      }
    >
      <div className="space-y-4">
        {fields.map((f, i) => (
          <div key={f.id} className="space-y-3 rounded-[var(--radius-control)] border p-4">
            <div className="flex items-start gap-3">
              <div className="grid flex-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Controller
                  control={form.control}
                  name={`positions.${i}.position_id`}
                  render={({ field }) => (
                    <Field label="Position" required error={err(i, "position_id")}>
                      <PositionSelect value={field.value || null} onChange={(v) => field.onChange(v ?? "")} allowCreate />
                    </Field>
                  )}
                />
                <Field label="Seats" required error={err(i, "open_positions")}>
                  <Input {...form.register(`positions.${i}.open_positions`)} inputMode="numeric" placeholder="10" />
                </Field>
              </div>
              <Button type="button" variant="ghost" size="icon" className="mt-6" aria-label={`Remove position ${i + 1}`} onClick={() => remove(i)}>
                <Trash2 />
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Field label="Salary" error={err(i, "salary")} className="lg:col-span-2">
                <Input {...form.register(`positions.${i}.salary`)} inputMode="numeric" placeholder="1800" />
              </Field>
              <Controller
                control={form.control}
                name={`positions.${i}.currency`}
                render={({ field }) => (
                  <Field label="Currency" error={err(i, "currency")}>
                    <CurrencySelect value={field.value || null} onChange={(v) => field.onChange(v ?? "")} />
                  </Field>
                )}
              />
              <Field label="Period (months)" error={err(i, "period_in_months")}>
                <Input {...form.register(`positions.${i}.period_in_months`)} inputMode="numeric" placeholder="24" />
              </Field>
              <Field label="Min age" error={err(i, "min_age")}>
                <Input {...form.register(`positions.${i}.min_age`)} inputMode="numeric" placeholder="21" />
              </Field>
              <Field label="Max age" error={err(i, "max_age")}>
                <Input {...form.register(`positions.${i}.max_age`)} inputMode="numeric" placeholder="45" />
              </Field>
            </div>
            <Controller
              control={form.control}
              name={`positions.${i}.gender`}
              render={({ field }) => (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-muted-foreground">Gender</span>
                  <div className="flex rounded-[var(--radius-control)] border p-0.5" role="radiogroup" aria-label="Gender">
                    {GENDER_OPTIONS.map((g) => (
                      <button
                        key={g.value}
                        type="button"
                        role="radio"
                        aria-checked={field.value === g.value}
                        onClick={() => field.onChange(g.value)}
                        className={cn("h-7 rounded-[6px] px-3 text-xs transition-colors", field.value === g.value ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            />
          </div>
        ))}
        {fields.length === 0 && <p className="rounded-[var(--radius-control)] border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No positions yet.</p>}
        {rootError && (
          <p role="alert" className="text-sm text-destructive">
            {rootError}
          </p>
        )}
      </div>
    </Section>
  );
}

function ReadonlyPositions({ demand }: { demand?: Demand }) {
  const label = useDemandPositionLabel();
  return (
    <Section title="Positions" action={<span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3.5" /> Admin manages positions</span>}>
      {demand?.positions.length ? (
        <ul className="divide-y text-sm">
          {demand.positions.map((p) => (
            <li key={p.demand_position_id} className="flex justify-between py-2">
              <span>{label(p)}</span>
              <span className="tabular text-muted-foreground">{p.open_positions ?? 0} seats</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No positions.</p>
      )}
    </Section>
  );
}

function DetailsSection({ form }: { form: Form }) {
  return (
    <Section title="Details">
      <div className="space-y-4">
        <Field label="Job details">
          <Textarea {...form.register("description")} rows={4} />
        </Field>
        <Field label="Requirements">
          <Textarea {...form.register("requirements")} rows={3} />
        </Field>
        {/* "Benefits" matches the API field `benefits` (was "Incentive details", spec 6.7). */}
        <Field label="Benefits">
          <Textarea {...form.register("benefits")} rows={3} placeholder="Food, accommodation, transport, overtime" />
        </Field>
        <Field label="Remarks">
          <Textarea {...form.register("remarks")} rows={2} />
        </Field>
      </div>
    </Section>
  );
}

function Checklist({ form, managePositions }: { form: Form; managePositions: boolean }) {
  const v = form.watch();
  const items = [
    { label: "Title", ok: Boolean(v.title?.trim()) },
    { label: "Company", ok: Boolean(v.company_id) },
    { label: "Country", ok: Boolean(v.country) },
    ...(managePositions ? [{ label: "At least one position", ok: v.positions.some((p) => p.position_id && p.open_positions) }] : []),
  ];
  const seats = v.positions.reduce((n, p) => n + (Number(p.open_positions) || 0), 0);
  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i.label} className={cn("flex items-center gap-2 text-sm", i.ok ? "text-foreground" : "text-muted-foreground")}>
            {i.ok ? <Check className="size-4 text-status-green-fg" /> : <CircleDashed className="size-4" />}
            {i.label}
          </li>
        ))}
      </ul>
      {managePositions && seats > 0 && (
        <p className="tabular text-xs text-muted-foreground">
          {v.positions.length} {v.positions.length === 1 ? "position" : "positions"}, {seats} seats
        </p>
      )}
    </div>
  );
}

/** One save with progress (F2): each API call is a line that ticks off. */
function SaveProgress({
  steps,
  saving,
  onClose,
  onRetry,
  openId,
  onOpen,
}: {
  steps: SaveStep[] | null;
  saving: boolean;
  onClose: () => void;
  onRetry: () => void;
  openId: string | null;
  onOpen: (id: string) => void;
}) {
  const failed = steps?.some((s) => s.state === "failed");
  const doneCount = steps?.filter((s) => s.state === "done").length ?? 0;
  // A single quick step needs no dialog; failures always show.
  const show = Boolean(steps) && (failed || (saving && (steps?.length ?? 0) > 1));
  return (
    <Dialog open={show} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent hideClose className="max-w-md">
        <DialogHeader>
          <DialogTitle>{saving ? "Saving…" : failed ? "Some steps did not save" : "Saved"}</DialogTitle>
          <DialogDescription>
            {saving ? `${doneCount} of ${steps?.length ?? 0} done` : failed ? "Saved steps are kept. Retry sends only what is left." : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={doneCount} aria-valuemax={steps?.length ?? 0}>
          <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${((doneCount / (steps?.length || 1)) * 100).toFixed(0)}%` }} />
        </div>
        <ul className="space-y-2">
          {steps?.map((s) => (
            <li key={s.id} className="flex items-start gap-2 text-sm">
              {s.state === "done" ? (
                <Check className="mt-0.5 size-4 shrink-0 text-status-green-fg" />
              ) : s.state === "running" ? (
                <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />
              ) : s.state === "failed" ? (
                <X className="mt-0.5 size-4 shrink-0 text-destructive" />
              ) : (
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0">
                <p className={s.state === "pending" ? "text-muted-foreground" : undefined}>{s.label}</p>
                {s.error && <p className="text-xs text-destructive">{s.error}</p>}
              </div>
            </li>
          ))}
        </ul>
        {failed && !saving && (
          <>
            <p className="flex gap-2 rounded-[var(--radius-control)] bg-status-amber-bg px-3 py-2 text-sm text-status-amber-fg">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {openId ? "The demand exists. Fix the problem and retry, or open it and finish later." : "Nothing was saved."}
            </p>
            <DialogFooter>
              {openId ? <Button onClick={() => onOpen(openId)}>Open demand</Button> : <Button onClick={onClose}>Close</Button>}
              <Button variant="primary" onClick={onRetry}>
                Retry
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <Skeleton className="h-72 rounded-[var(--radius-card)]" />
          <Skeleton className="h-48 rounded-[var(--radius-card)]" />
        </div>
        <Skeleton className="h-56 rounded-[var(--radius-card)]" />
      </div>
    </div>
  );
}

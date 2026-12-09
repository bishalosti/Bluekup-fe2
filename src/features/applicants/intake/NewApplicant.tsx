import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useBlocker, useNavigate, useSearchParams } from "react-router";
import { Controller, useFieldArray, useForm, type FieldPath, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Check, ChevronDown, Circle, IdCard, Keyboard, Plus, Sparkles, Trash2, X } from "lucide-react";
import { isApiError } from "@/api/client";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useAgencies, useDemandsList } from "@/api/queries";
import { MARITAL_STATUSES, type ApplicantWrite } from "@/api/types";
import { useSessionUser } from "@/auth/session";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Combobox } from "@/components/shared/Combobox";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DateField } from "@/components/shared/DateField";
import { Field } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { CountrySelect, EnumSelect, NationalitySelect, PositionSelect } from "@/components/shared/Selects";
import { formatDate } from "@/lib/format";
import { cn, humanize } from "@/lib/utils";
import { usePositionText } from "../AddToDemandDialog";
import { GENDERS, agencyLabel, fullName, nationalityLabel } from "../model";
import { mapScan } from "./mapScan";
import { PassportScanner } from "./PassportScanner";
import { REQUIRED, ageWarning, emptyIntake, intakeSchema, type IntakeOutput, type IntakeValues } from "./schema";

type Form = UseFormReturn<IntakeValues, unknown, IntakeOutput>;

interface Duplicate {
  passport?: string;
  message: string;
  existing?: { id: string; name: string } | null;
}

/** Looks up an existing applicant by passport number (one call, used for duplicate banners). */
async function findByPassport(passport: string) {
  const res = await ep.applicants.list({ search: passport, limit: 5 });
  const hit = res.items.find((a) => a.pp_number?.toUpperCase() === passport.toUpperCase());
  return hit ? { id: hit.applicant_id, name: hit.name || "existing applicant" } : null;
}

const LANGUAGE_SUGGESTIONS = ["Nepali", "Hindi", "English", "Arabic", "Urdu", "Bengali", "Maithili", "Bhojpuri", "Malay", "Japanese", "Korean"];

/** New applicant intake (spec 6.4): one page, scan first, sticky summary. */
export default function NewApplicant() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const user = useSessionUser();
  const isAgency = user?.role === "agency";

  const form: Form = useForm<IntakeValues, unknown, IntakeOutput>({
    resolver: zodResolver(intakeSchema),
    defaultValues: emptyIntake(isAgency ? user?.name : ""),
    mode: "onTouched",
  });

  const [showScanner, setShowScanner] = useState(params.get("mode") !== "manual");
  const [prefilled, setPrefilled] = useState<Set<string>>(new Set());
  const [scanError, setScanError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<Duplicate | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const saved = useRef(false);

  // A field stops being highlighted once the user edits it.
  useEffect(() => {
    const sub = form.watch((_v, { name, type }) => {
      if (type === "change" && name) {
        setPrefilled((s) => {
          if (!s.has(name)) return s;
          const next = new Set(s);
          next.delete(name);
          return next;
        });
      }
    });
    return () => sub.unsubscribe();
  }, [form]);

  const applyScan = (scan: Parameters<typeof mapScan>[0]) => {
    const { values, fields } = mapScan(scan);
    for (const [k, v] of Object.entries(values)) {
      form.setValue(k as keyof IntakeValues, v as never, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
    }
    setPrefilled((s) => new Set([...s, ...fields]));
    setDuplicate(null);
  };

  const showDuplicate = async (passport: string | undefined, message: string) => {
    setDuplicate({ passport, message, existing: undefined });
    const existing = passport ? await findByPassport(passport).catch(() => null) : null;
    setDuplicate({ passport, message, existing });
  };

  // Early duplicate check when the passport number is entered by hand.
  const checkPassport = async () => {
    const pp = form.getValues("pp_number").trim().toUpperCase();
    if (pp.length < 6) return;
    const existing = await findByPassport(pp).catch(() => null);
    if (existing) setDuplicate({ passport: pp, message: `Passport ${pp} is already registered.`, existing });
    else setDuplicate((d) => (d?.passport === pp ? null : d));
  };

  const dirty = form.formState.isDirty;
  const submitting = form.formState.isSubmitting;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saved.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (saved.current) return;
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const submit = (then: "open" | "another") =>
    form.handleSubmit(
      async (v) => {
        setFormError(null);
        const body = toApplicantWrite(v);
        try {
          const res = await ep.applicants.create(body);
          void qc.invalidateQueries({ queryKey: keys.applicantsAll() });
          void qc.invalidateQueries({ queryKey: keys.dashboard() });
          const name = fullName(v) || "Applicant";
          if (then === "open") {
            saved.current = true;
            toast.success(`${name} saved`);
            navigate(`/applicants/${res.applicant_id}`, { replace: true });
          } else {
            toast.success(`${name} saved`, { action: { label: "Open", onClick: () => navigate(`/applicants/${res.applicant_id}`) } });
            form.reset(emptyIntake(isAgency ? user?.name : ""));
            setPrefilled(new Set());
            setDuplicate(null);
            setShowScanner(true);
            window.scrollTo({ top: 0, behavior: "smooth" });
            document.getElementById("main")?.scrollTo({ top: 0, behavior: "smooth" });
          }
        } catch (e) {
          if (!isApiError(e)) return setFormError("Something went wrong. Try again.");
          if (e.kind === "unprocessable" && /passport|duplicate|exist/i.test(e.message)) return showDuplicate(v.pp_number, e.message);
          if (e.kind === "validation" && e.field && e.field in v) {
            form.setError(e.field as FieldPath<IntakeValues>, { message: e.message.replace(/^Invalid request:\s*/i, "") }, { shouldFocus: true });
            return;
          }
          setFormError(e.message);
        }
      },
      () => setFormError("Some details need attention. Check the highlighted fields."),
    )();

  const values = form.watch();
  const missing = REQUIRED.filter((r) => !values[r.name] || (typeof values[r.name] === "string" && !(values[r.name] as string).trim()));

  return (
    <div className="space-y-6 pb-24 lg:pb-0">
      <PageHeader title="New applicant" description="Scan the passport to fill most fields, then check and complete the rest." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {duplicate && <DuplicateBanner duplicate={duplicate} onClose={() => setDuplicate(null)} />}

          <Section
            title="Scan passport"
            icon={<IdCard />}
            action={
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowScanner((s) => !s)}>
                {showScanner ? (
                  <>
                    <Keyboard /> Enter manually
                  </>
                ) : (
                  <>
                    <IdCard /> Scan instead
                  </>
                )}
              </Button>
            }
          >
            {showScanner ? (
              <div className="space-y-3">
                <PassportScanner onResult={applyScan} onDuplicate={showDuplicate} onError={setScanError} />
                {scanError && (
                  <p role="alert" className="flex gap-2 rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2.5 text-sm text-status-red-fg">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {scanError}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Entering details by hand. Required fields are marked with *.</p>
            )}
          </Section>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submit("open");
            }}
            className="space-y-5"
          >
            <PassportSection form={form} prefilled={prefilled} onPassportBlur={checkPassport} />
            <PersonalSection form={form} prefilled={prefilled} />
            <ContactSection form={form} prefilled={prefilled} />
            <PreferencesSection form={form} isAgency={isAgency} agencyId={user?.agencyId} />
            <LanguagesSection form={form} />
            <EducationSection form={form} />
            <ExperienceSection form={form} />
            <DemandSection form={form} />
            <button type="submit" hidden />
          </form>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Summary
            values={values}
            missing={missing.map((m) => m.label)}
            prefilledCount={prefilled.size}
            error={formError}
            submitting={submitting}
            onSave={() => submit("open")}
            onSaveAnother={() => submit("another")}
          />
        </aside>
      </div>

      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
        <Button className="flex-1" onClick={() => submit("another")} disabled={submitting}>
          Save and add another
        </Button>
        <Button variant="primary" className="flex-1" loading={submitting} onClick={() => submit("open")}>
          Save applicant
        </Button>
      </div>

      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        title="Leave without saving?"
        description="This applicant has not been saved. Your changes will be lost."
        confirmLabel="Leave"
        onConfirm={() => blocker.state === "blocked" && blocker.proceed()}
      />
    </div>
  );
}

/* ---------- Body mapping ---------- */

function toApplicantWrite(v: IntakeOutput): ApplicantWrite {
  const { demand_id, demand_position_id, languages, educations, work_experiences, ...rest } = v;
  const personal: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(rest)) {
    if (val == null) continue;
    if (typeof val === "string" && !val.trim()) continue;
    personal[k] = typeof val === "string" ? val.trim() : val;
  }
  const clean = <T extends Record<string, unknown>>(rows: T[]) =>
    rows
      .map((r) => Object.fromEntries(Object.entries(r).filter(([, x]) => x != null && String(x).trim())) as T)
      .filter((r) => Object.keys(r).length > 0);
  return {
    personal: {
      ...(personal as ApplicantWrite["personal"]),
      languages: languages.filter(Boolean),
      educations: clean(educations),
      work_experiences: clean(work_experiences),
    },
    // Always the demand position row id, never the position code (spec F3, SRS 7.5).
    demands: demand_id && demand_position_id ? [{ demand_id, demand_position_id }] : undefined,
  };
}

/* ---------- Layout pieces ---------- */

function Section({
  title,
  icon,
  action,
  children,
  collapsible,
  defaultOpen = true,
  description,
}: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  description?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const body = !collapsible || open;
  return (
    <Card>
      <div className={cn("flex items-center justify-between gap-3 px-5 py-4", body && "border-b")}>
        {collapsible ? (
          <button type="button" className="flex flex-1 items-center gap-2 text-left" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform duration-150", !open && "-rotate-90")} />
            <span className="text-[15px] font-semibold">{title}</span>
            {description && !open && <span className="truncate text-xs text-muted-foreground">{description}</span>}
          </button>
        ) : (
          <h2 className="flex items-center gap-2 text-[15px] font-semibold [&_svg]:size-4 [&_svg]:text-muted-foreground">
            {icon}
            {title}
          </h2>
        )}
        {action}
      </div>
      {body && <div className="p-5">{children}</div>}
    </Card>
  );
}

const grid = "grid gap-x-4 gap-y-4 sm:grid-cols-2";

function TextInput({ form, name, label, required, prefilled, hint, ...rest }: { form: Form; name: FieldPath<IntakeValues>; label: string; required?: boolean; prefilled?: Set<string>; hint?: ReactNode } & Omit<React.ComponentProps<"input">, "form" | "name">) {
  const error = form.getFieldState(name, form.formState).error?.message;
  return (
    <Field label={label} required={required} error={error} hint={hint ?? (prefilled?.has(name) ? "From scan, please check" : undefined)} highlight={prefilled?.has(name)}>
      <Input {...form.register(name)} {...rest} />
    </Field>
  );
}

function DateInput({ form, name, label, required, prefilled, hint, ...rest }: { form: Form; name: FieldPath<IntakeValues>; label: string; required?: boolean; prefilled?: Set<string>; hint?: ReactNode; fromYear?: number; toYear?: number }) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field label={label} required={required} error={fieldState.error?.message} hint={hint ?? (prefilled?.has(name) ? "From scan, please check" : undefined)} highlight={prefilled?.has(name)}>
          <DateField value={(field.value as string | null) ?? null} onChange={(v) => field.onChange(v)} onBlur={field.onBlur} {...rest} />
        </Field>
      )}
    />
  );
}

/* ---------- Sections ---------- */

function PassportSection({ form, prefilled, onPassportBlur }: { form: Form; prefilled: Set<string>; onPassportBlur: () => void }) {
  const reg = form.register("pp_number");
  const ppError = form.getFieldState("pp_number", form.formState).error?.message;
  const thisYear = new Date().getFullYear();
  return (
    <Section title="Passport">
      <div className={grid}>
        <Field label="Passport no" required error={ppError} hint={prefilled.has("pp_number") ? "From scan, please check" : undefined} highlight={prefilled.has("pp_number")}>
          <Input
            {...reg}
            autoCapitalize="characters"
            autoComplete="off"
            className="tabular uppercase"
            onBlur={(e) => {
              void reg.onBlur(e);
              onPassportBlur();
            }}
          />
        </Field>
        <TextInput form={form} name="pp_type" label="Passport type" prefilled={prefilled} placeholder="P" />
        <DateInput form={form} name="pp_issue_date" label="Issue date" required prefilled={prefilled} fromYear={thisYear - 15} toYear={thisYear} />
        <DateInput form={form} name="pp_expiration_date" label="Expiry date" required prefilled={prefilled} fromYear={thisYear - 5} toYear={thisYear + 15} />
        <TextInput form={form} name="pp_place_of_issue" label="Place of issue" prefilled={prefilled} />
        <TextInput form={form} name="pp_file_no" label="PP file no" prefilled={prefilled} />
      </div>
    </Section>
  );
}

function PersonalSection({ form, prefilled }: { form: Form; prefilled: Set<string> }) {
  const dob = form.watch("date_of_birth");
  const warning = ageWarning(dob);
  const thisYear = new Date().getFullYear();
  return (
    <Section title="Personal">
      <div className={grid}>
        <TextInput form={form} name="first_name" label="First name" required prefilled={prefilled} autoComplete="off" />
        <TextInput form={form} name="middle_name" label="Middle name" prefilled={prefilled} autoComplete="off" />
        <TextInput form={form} name="last_name" label="Last name" required prefilled={prefilled} autoComplete="off" />
        <DateInput
          form={form}
          name="date_of_birth"
          label="Date of birth"
          required
          prefilled={prefilled}
          fromYear={thisYear - 75}
          toYear={thisYear}
          hint={warning ? <span className="text-status-amber-fg">{warning}</span> : undefined}
        />
        <Controller
          control={form.control}
          name="gender"
          render={({ field, fieldState }) => (
            <Field label="Gender" required error={fieldState.error?.message} highlight={prefilled.has("gender")} hint={prefilled.has("gender") ? "From scan, please check" : undefined}>
              <EnumSelect value={field.value || null} onChange={(v) => field.onChange(v ?? "")} options={GENDERS} placeholder="Select gender" />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="nationality"
          render={({ field, fieldState }) => (
            <Field label="Nationality" required error={fieldState.error?.message} highlight={prefilled.has("nationality")} hint={prefilled.has("nationality") ? "From scan, please check" : undefined}>
              <NationalitySelect value={field.value || null} onChange={(v) => field.onChange(v ?? "")} />
            </Field>
          )}
        />
        <TextInput form={form} name="place_of_birth" label="Place of birth" prefilled={prefilled} />
        <Controller
          control={form.control}
          name="marital_status"
          render={({ field }) => (
            <Field label="Marital status">
              <EnumSelect value={field.value || null} onChange={(v) => field.onChange(v ?? "")} clearable options={MARITAL_STATUSES.map((m) => ({ value: m, label: humanize(m) }))} placeholder="Select" />
            </Field>
          )}
        />
        <TextInput form={form} name="father_name" label="Father's name" prefilled={prefilled} />
        <TextInput form={form} name="mother_name" label="Mother's name" prefilled={prefilled} />
        <TextInput form={form} name="spouse_name" label="Spouse's name" prefilled={prefilled} />
        <div className="grid grid-cols-2 gap-4">
          <TextInput form={form} name="height" label="Height (ft)" inputMode="decimal" placeholder="5.6" />
          <TextInput form={form} name="weight" label="Weight (kg)" inputMode="decimal" placeholder="65" />
        </div>
      </div>
    </Section>
  );
}

function ContactSection({ form, prefilled }: { form: Form; prefilled: Set<string> }) {
  return (
    <Section title="Contact">
      <div className={grid}>
        <Controller
          control={form.control}
          name="phone_primary"
          render={({ field, fieldState }) => (
            <Field label="Primary phone" required error={fieldState.error?.message}>
              <PhoneInput value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="phone_secondary"
          render={({ field, fieldState }) => (
            <Field label="Secondary phone" error={fieldState.error?.message}>
              <PhoneInput value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} />
            </Field>
          )}
        />
        <TextInput form={form} name="email" label="Email" type="email" inputMode="email" autoComplete="off" />
        <div className="hidden sm:block" />
        <TextInput form={form} name="address" label="Permanent address" prefilled={prefilled} />
        <TextInput form={form} name="local_address" label="Local address" prefilled={prefilled} />
      </div>
    </Section>
  );
}

function PreferencesSection({ form, isAgency, agencyId }: { form: Form; isAgency: boolean; agencyId?: string }) {
  const agencies = useAgencies({ enabled: isAgency });
  const ownAgency = agencies.data?.find((a) => a.agency_id === agencyId);
  return (
    <Section title="Work preferences">
      <div className={grid}>
        <Controller
          control={form.control}
          name="preferred_position"
          render={({ field }) => (
            <Field label="Preferred position">
              <PositionSelect value={field.value ?? null} onChange={field.onChange} clearable />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="preferred_country"
          render={({ field }) => (
            <Field label="Preferred country">
              <CountrySelect value={field.value ?? null} onChange={field.onChange} clearable />
            </Field>
          )}
        />
        <TextInput form={form} name="trade" label="Trade" placeholder="e.g. Electrician" />
        <TextInput form={form} name="applicant_category" label="Category" />
        <TextInput form={form} name="referenced_by" label="Agent / Referred by" hint={isAgency ? "Defaults to you." : undefined} />
        {isAgency ? (
          <Field label="Agency" hint="Set from your account.">
            <Input value={agencyLabel(ownAgency?.name)} readOnly disabled />
          </Field>
        ) : (
          <Field label="Agency" hint="The API assigns applicants added by Admin or Super Agency to head office.">
            <Input value="Head office" readOnly disabled />
          </Field>
        )}
        <TextInput form={form} name="link1" label="Video link 1" type="url" placeholder="https://" />
        <TextInput form={form} name="link2" label="Video link 2" type="url" placeholder="https://" />
        <Field label="Remarks" className="sm:col-span-2">
          <Textarea {...form.register("remarks")} rows={2} />
        </Field>
      </div>
    </Section>
  );
}

function LanguagesSection({ form }: { form: Form }) {
  const langs = form.watch("languages");
  const [text, setText] = useState("");
  const add = (l: string) => {
    const v = l.trim();
    if (!v || langs.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    form.setValue("languages", [...langs, v], { shouldDirty: true });
    setText("");
  };
  return (
    <Section title="Languages" collapsible defaultOpen={false} description={langs.length ? langs.join(", ") : "Optional"}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {langs.map((l) => (
            <span key={l} className="inline-flex h-7 items-center gap-1 rounded-full bg-muted pr-1 pl-3 text-sm">
              {l}
              <button type="button" aria-label={`Remove ${l}`} className="rounded-full p-0.5 text-muted-foreground hover:text-foreground" onClick={() => form.setValue("languages", langs.filter((x) => x !== l), { shouldDirty: true })}>
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
        <Input
          placeholder="Type a language and press Enter"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(text);
            }
          }}
          className="max-w-sm"
        />
        <div className="flex flex-wrap gap-1.5">
          {LANGUAGE_SUGGESTIONS.filter((s) => !langs.includes(s)).map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed px-2.5 text-xs text-muted-foreground transition-colors hover:border-solid hover:text-foreground">
              <Plus className="size-3" /> {s}
            </button>
          ))}
        </div>
      </div>
    </Section>
  );
}

function EducationSection({ form }: { form: Form }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "educations" });
  return (
    <Section title="Education" collapsible defaultOpen={false} description={fields.length ? `${fields.length} added` : "Optional"}>
      <div className="space-y-3">
        {fields.map((f, i) => (
          <div key={f.id} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_120px_auto]">
            <Field label="School or college">
              <Input {...form.register(`educations.${i}.school`)} />
            </Field>
            <Field label="Level">
              <Input {...form.register(`educations.${i}.level`)} placeholder="SEE, +2, Bachelor" />
            </Field>
            <Field label="Year">
              <Input {...form.register(`educations.${i}.year`)} inputMode="numeric" maxLength={4} />
            </Field>
            <Button type="button" variant="ghost" size="icon" aria-label="Remove education" onClick={() => remove(i)}>
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button type="button" size="sm" onClick={() => append({ school: "", level: "", year: "" })}>
          <Plus /> Add education
        </Button>
      </div>
    </Section>
  );
}

function ExperienceSection({ form }: { form: Form }) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "work_experiences" });
  return (
    <Section title="Work experience" collapsible defaultOpen={false} description={fields.length ? `${fields.length} added` : "Optional"}>
      <div className="space-y-4">
        {fields.map((f, i) => (
          <div key={f.id} className="space-y-3 rounded-[var(--radius-control)] border p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Company">
                <Input {...form.register(`work_experiences.${i}.company`)} />
              </Field>
              <Field label="Position">
                <Input {...form.register(`work_experiences.${i}.position`)} />
              </Field>
              <Controller
                control={form.control}
                name={`work_experiences.${i}.country`}
                render={({ field }) => (
                  <Field label="Country">
                    <CountrySelect value={field.value ?? null} onChange={field.onChange} clearable />
                  </Field>
                )}
              />
              <div className="grid grid-cols-2 gap-3">
                <Controller
                  control={form.control}
                  name={`work_experiences.${i}.start_date`}
                  render={({ field }) => (
                    <Field label="From">
                      <DateField value={field.value ?? null} onChange={field.onChange} />
                    </Field>
                  )}
                />
                <Controller
                  control={form.control}
                  name={`work_experiences.${i}.end_date`}
                  render={({ field }) => (
                    <Field label="To">
                      <DateField value={field.value ?? null} onChange={field.onChange} />
                    </Field>
                  )}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="destructive-ghost" size="sm" onClick={() => remove(i)}>
                <Trash2 /> Remove
              </Button>
            </div>
          </div>
        ))}
        <Button type="button" size="sm" onClick={() => append({ company: "", position: "", start_date: null, end_date: null, country: null })}>
          <Plus /> Add work experience
        </Button>
      </div>
    </Section>
  );
}

function DemandSection({ form }: { form: Form }) {
  const [open, setOpen] = useState(false);
  const demandsQ = useDemandsList({ status: ["ACTIVE"], limit: 100 });
  const positionText = usePositionText();
  const demandId = form.watch("demand_id");
  const demand = demandsQ.items.find((d) => d.demand_id === demandId);
  const positions = useMemo(() => demand?.positions ?? [], [demand]);

  useEffect(() => {
    form.setValue("demand_position_id", positions.length === 1 ? positions[0].demand_position_id : null, { shouldDirty: Boolean(demandId) });
  }, [positions, form, demandId]);

  return (
    <Card>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={cn("flex w-full items-center gap-2 px-5 py-4 text-left", open && "border-b")}>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform duration-150", !open && "-rotate-90")} />
        <span className="text-[15px] font-semibold">Add to demand now</span>
        <span className="text-xs text-muted-foreground">{demand ? demand.title : "Optional"}</span>
      </button>
      {open && (
        <div className={cn("p-5", grid)}>
          <Controller
            control={form.control}
            name="demand_id"
            render={({ field, fieldState }) => (
              <Field label="Demand" error={fieldState.error?.message}>
                <Combobox
                  value={field.value ?? null}
                  onChange={field.onChange}
                  clearable
                  loading={demandsQ.isLoading}
                  placeholder={demandsQ.error ? "Could not load demands" : "Select demand"}
                  emptyText="No active demands"
                  options={demandsQ.items.map((d) => ({ value: d.demand_id, label: d.title || "Untitled demand", hint: d.country ?? undefined }))}
                />
              </Field>
            )}
          />
          {demand && (
            <Controller
              control={form.control}
              name="demand_position_id"
              render={({ field, fieldState }) => (
                <Field label="Position" required error={fieldState.error?.message ?? (positions.length === 0 ? "This demand has no positions yet." : undefined)}>
                  <Combobox
                    value={field.value ?? null}
                    onChange={field.onChange}
                    disabled={positions.length === 0}
                    placeholder="Select position"
                    options={positions.map((p) => ({ value: p.demand_position_id, label: positionText(p) }))}
                  />
                </Field>
              )}
            />
          )}
        </div>
      )}
    </Card>
  );
}

/* ---------- Summary and banners ---------- */

function Summary({
  values,
  missing,
  prefilledCount,
  error,
  submitting,
  onSave,
  onSaveAnother,
}: {
  values: IntakeValues;
  missing: string[];
  prefilledCount: number;
  error: string | null;
  submitting: boolean;
  onSave: () => void;
  onSaveAnother: () => void;
}) {
  const name = fullName(values) || "New applicant";
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b px-5 py-4">
        <Avatar name={fullName(values) || undefined} className="size-12 text-sm" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{name}</p>
          <p className="tabular truncate text-sm text-muted-foreground">{values.pp_number || "Passport no"}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-b px-5 py-4 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Nationality</dt>
          <dd>{nationalityLabel(values.nationality)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Date of birth</dt>
          <dd>{formatDate(values.date_of_birth)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-muted-foreground">Passport expiry</dt>
          <dd>{formatDate(values.pp_expiration_date)}</dd>
        </div>
      </dl>

      <div className="space-y-2 px-5 py-4">
        {prefilledCount > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-primary-soft-foreground">
            <Sparkles className="size-3.5" /> {prefilledCount} fields filled from the scan
          </p>
        )}
        {missing.length === 0 ? (
          <p className="flex items-center gap-1.5 text-sm text-status-green-fg">
            <Check className="size-4" /> All required fields done
          </p>
        ) : (
          <>
            <p className="text-xs font-medium text-muted-foreground">Still needed</p>
            <ul className="space-y-1">
              {missing.map((m) => (
                <li key={m} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Circle className="size-3" /> {m}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="mx-5 mb-3 rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
          {error}
        </p>
      )}

      <div className="hidden flex-col gap-2 border-t px-5 py-4 lg:flex">
        <Button variant="primary" loading={submitting} onClick={onSave}>
          Save applicant
        </Button>
        <Button onClick={onSaveAnother} disabled={submitting}>
          Save and add another
        </Button>
      </div>
    </Card>
  );
}

function DuplicateBanner({ duplicate, onClose }: { duplicate: Duplicate; onClose: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-[var(--radius-card)] border border-status-amber-dot/30 bg-status-amber-bg px-4 py-3 text-sm text-status-amber-fg animate-in fade-in-0 duration-150">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium">This passport is already registered{duplicate.passport ? ` (${duplicate.passport})` : ""}.</p>
        {duplicate.existing ? (
          <p>
            It belongs to{" "}
            <Link to={`/applicants/${duplicate.existing.id}`} className="font-medium underline underline-offset-2">
              {duplicate.existing.name}
            </Link>
            . Open that profile instead of creating a new one.
          </p>
        ) : duplicate.existing === undefined ? (
          <p>Looking up the existing applicant…</p>
        ) : (
          <p>{duplicate.message} It may belong to another agency you cannot see.</p>
        )}
      </div>
      <button type="button" aria-label="Dismiss" onClick={onClose} className="rounded p-0.5 hover:bg-black/5">
        <X className="size-4" />
      </button>
    </div>
  );
}

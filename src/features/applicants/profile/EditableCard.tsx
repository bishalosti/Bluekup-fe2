import { useState, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { isApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Combobox } from "@/components/shared/Combobox";
import { DateField } from "@/components/shared/DateField";
import { Field } from "@/components/shared/Field";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { CountrySelect, NationalitySelect, PositionSelect } from "@/components/shared/Selects";
import { cn } from "@/lib/utils";

export type FieldKind = "text" | "textarea" | "date" | "phone" | "nationality" | "position" | "country" | "select" | "readonly";

export interface CardField {
  name: string;
  label: string;
  kind?: FieldKind;
  options?: { value: string; label: string }[];
  /** How the value reads in view mode. Defaults to the raw value or an em dash. */
  display?: (value: unknown) => ReactNode;
  required?: boolean;
  validate?: (value: string, all: Record<string, string>) => string | undefined;
  wide?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  hint?: string;
}

/**
 * Read card with its own inline Edit (spec 6.5 "each card has Edit, for that card only").
 * Only changed fields are passed to onSave.
 */
export function EditableCard({
  title,
  fields,
  values,
  canEdit,
  onSave,
  footer,
  action,
  className,
}: {
  title: string;
  fields: CardField[];
  values: Record<string, unknown>;
  canEdit: boolean;
  onSave: (changed: Record<string, string | null>) => Promise<unknown>;
  footer?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const start = () => {
    setDraft(Object.fromEntries(fields.map((f) => [f.name, values[f.name] == null ? "" : String(values[f.name])])));
    setErrors({});
    setFormError(null);
    setEditing(true);
  };

  const save = async () => {
    const errs: Record<string, string> = {};
    for (const f of fields) {
      if (f.kind === "readonly") continue;
      const v = (draft[f.name] ?? "").trim();
      if (f.required && !v) errs[f.name] = `${f.label} is required`;
      else if (f.validate) {
        const e = f.validate(v, draft);
        if (e) errs[f.name] = e;
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const changed: Record<string, string | null> = {};
    for (const f of fields) {
      if (f.kind === "readonly") continue;
      const before = values[f.name] == null ? "" : String(values[f.name]);
      const after = (draft[f.name] ?? "").trim();
      if (before !== after) changed[f.name] = after || null;
    }
    if (!Object.keys(changed).length) return setEditing(false);

    setSaving(true);
    setFormError(null);
    try {
      await onSave(changed);
      setEditing(false);
    } catch (e) {
      if (isApiError(e) && e.field && fields.some((f) => f.name === e.field)) setErrors({ [e.field]: e.message.replace(/^Invalid request:\s*/i, "") });
      else setFormError(isApiError(e) ? e.message : "Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const set = (name: string, v: string | null) => setDraft((d) => ({ ...d, [name]: v ?? "" }));

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        <div className="flex items-center gap-1">
          {action}
          {canEdit && !editing && (
            <Button variant="ghost" size="sm" onClick={start}>
              <Pencil /> Edit
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <form
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <Field key={f.name} label={f.label} required={f.required} error={errors[f.name]} hint={f.hint} className={f.wide ? "sm:col-span-2" : undefined}>
                {renderInput(f, draft[f.name] ?? "", (v) => set(f.name, v))}
              </Field>
            ))}
          </div>
          {formError && <p role="alert" className="rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">{formError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Save
            </Button>
          </div>
        </form>
      ) : (
        <dl className="grid flex-1 content-start gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
          {fields.map((f) => {
            const v = values[f.name];
            const shown = f.display ? f.display(v) : v == null || v === "" || v === "N/A" ? "—" : String(v);
            return (
              <div key={f.name} className={cn("min-w-0 space-y-1", f.wide && "sm:col-span-2")}>
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className="text-sm break-words">{shown}</dd>
              </div>
            );
          })}
        </dl>
      )}
      {footer && !editing && <div className="border-t px-5 py-3">{footer}</div>}
    </Card>
  );
}

function renderInput(f: CardField, value: string, onChange: (v: string | null) => void) {
  switch (f.kind) {
    case "readonly":
      return <Input value={value} readOnly disabled />;
    case "textarea":
      return <Textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />;
    case "date":
      return <DateField value={value || null} onChange={onChange} />;
    case "phone":
      return <PhoneInput value={value} onChange={onChange} />;
    case "nationality":
      return <NationalitySelect value={value || null} onChange={onChange} />;
    case "position":
      return <PositionSelect value={value || null} onChange={onChange} clearable />;
    case "country":
      return <CountrySelect value={value || null} onChange={onChange} clearable />;
    case "select":
      return <Combobox value={value || null} onChange={onChange} options={f.options ?? []} clearable={!f.required} />;
    default:
      return <Input value={value} inputMode={f.inputMode} onChange={(e) => onChange(e.target.value)} />;
  }
}

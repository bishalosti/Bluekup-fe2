import { useState } from "react";
import { GraduationCap, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { isApiError } from "@/api/client";
import type { ApplicantDetail, Education, WorkExperience } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/shared/DateField";
import { CountrySelect } from "@/components/shared/Selects";
import { display, formatDate } from "@/lib/format";
import { useUpdateApplicant } from "../mutations";

/** Two simple editable lists (spec 6.5). Saving sends the whole list. */
export function EducationTab({ applicant }: { applicant: ApplicantDetail }) {
  const can = useCan();
  const canEdit = can("applicant.edit") && !applicant.personal.cancelled;
  const update = useUpdateApplicant(applicant.applicant_id);
  const p = applicant.personal;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ListCard<Education>
        title="Education"
        icon={<GraduationCap />}
        items={p.educations ?? []}
        canEdit={canEdit}
        blank={{ school: "", level: "", year: "" }}
        onSave={(items) => update.mutateAsync({ personal: { educations: items } })}
        view={(e) => (
          <>
            <p className="font-medium">{display(e.school)}</p>
            <p className="text-sm text-muted-foreground">{[e.level, e.year].filter(Boolean).join(" · ") || "—"}</p>
          </>
        )}
        edit={(e, set) => (
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_90px]">
            <Input aria-label="School or college" placeholder="School or college" value={e.school ?? ""} onChange={(ev) => set({ ...e, school: ev.target.value })} />
            <Input aria-label="Level" placeholder="Level" value={e.level ?? ""} onChange={(ev) => set({ ...e, level: ev.target.value })} />
            <Input aria-label="Year" placeholder="Year" inputMode="numeric" maxLength={4} value={e.year ?? ""} onChange={(ev) => set({ ...e, year: ev.target.value })} />
          </div>
        )}
      />
      <ListCard<WorkExperience>
        title="Work experience"
        icon={<Wrench />}
        items={p.work_experiences ?? []}
        canEdit={canEdit}
        blank={{ company: "", position: "", country: "", start_date: "", end_date: "" }}
        onSave={(items) => update.mutateAsync({ personal: { work_experiences: items } })}
        view={(w) => (
          <>
            <p className="font-medium">
              {display(w.position)} <span className="font-normal text-muted-foreground">at</span> {display(w.company)}
            </p>
            <p className="text-sm text-muted-foreground">
              {[w.country, [formatDate(w.start_date, ""), formatDate(w.end_date, "")].filter(Boolean).join(" to ")].filter(Boolean).join(" · ") || "—"}
            </p>
          </>
        )}
        edit={(w, set) => (
          <div className="grid gap-2 sm:grid-cols-2">
            <Input aria-label="Company" placeholder="Company" value={w.company ?? ""} onChange={(ev) => set({ ...w, company: ev.target.value })} />
            <Input aria-label="Position" placeholder="Position" value={w.position ?? ""} onChange={(ev) => set({ ...w, position: ev.target.value })} />
            <CountrySelect value={w.country || null} onChange={(v) => set({ ...w, country: v ?? "" })} placeholder="Country" />
            <div className="grid grid-cols-2 gap-2">
              <DateField value={w.start_date || null} onChange={(v) => set({ ...w, start_date: v ?? "" })} placeholder="From" />
              <DateField value={w.end_date || null} onChange={(v) => set({ ...w, end_date: v ?? "" })} placeholder="To" />
            </div>
          </div>
        )}
      />
    </div>
  );
}

function ListCard<T extends object>({
  title,
  icon,
  items,
  canEdit,
  blank,
  onSave,
  view,
  edit,
}: {
  title: string;
  icon: React.ReactNode;
  items: T[];
  canEdit: boolean;
  blank: T;
  onSave: (items: T[]) => Promise<unknown>;
  view: (item: T) => React.ReactNode;
  edit: (item: T, set: (next: T) => void) => React.ReactNode;
}) {
  const [draft, setDraft] = useState<T[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!draft) return;
    const cleaned = draft.filter((d) => Object.values(d as Record<string, unknown>).some((v) => v != null && String(v).trim()));
    setSaving(true);
    setError(null);
    try {
      await onSave(cleaned);
      setDraft(null);
    } catch (e) {
      setError(isApiError(e) ? e.message : "Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between border-b px-5 py-3">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold [&_svg]:size-4 [&_svg]:text-muted-foreground">
          {icon} {title}
        </h3>
        {canEdit && !draft && (
          <Button variant="ghost" size="sm" onClick={() => setDraft(items.length ? items.map((i) => ({ ...i })) : [{ ...blank }])}>
            <Pencil /> Edit
          </Button>
        )}
      </div>
      {draft ? (
        <div className="space-y-3 p-5">
          {draft.map((item, i) => (
            <div key={i} className="flex items-start gap-2">
              <div className="flex-1">{edit(item, (next) => setDraft((d) => d!.map((x, j) => (j === i ? next : x))))}</div>
              <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => setDraft((d) => d!.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button size="sm" onClick={() => setDraft((d) => [...(d ?? []), { ...blank }])}>
            <Plus /> Add
          </Button>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button onClick={() => setDraft(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={save}>
              Save
            </Button>
          </div>
        </div>
      ) : items.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">Nothing added yet.</p>
      ) : (
        <ul className="divide-y">
          {items.map((item, i) => (
            <li key={i} className="px-5 py-3">
              {view(item)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

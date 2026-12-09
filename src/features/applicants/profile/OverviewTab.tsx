import { formatDistanceToNowStrict } from "date-fns";
import type { ApplicantDemand, ApplicantDetail, ApplicantPersonal } from "@/api/types";
import { MARITAL_STATUSES } from "@/api/types";
import { useRole } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Pill } from "@/components/shared/Pills";
import { isE164Phone } from "@/components/shared/PhoneInput";
import { display, formatDate, parseDate } from "@/lib/format";
import { humanize } from "@/lib/utils";
import { GENDERS, expiryState, genderLabel, nationalityLabel, usePositionLabel } from "../model";
import { useUpdateApplicant, useUpdateApplication } from "../mutations";
import { EditableCard, type CardField } from "./EditableCard";
import { OverviewSidebar } from "./OverviewSidebar";

const dateView = (v: unknown) => formatDate(v as string);
const range = (min: number, max: number, unit: string) => (v: string) => {
  if (!v) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? undefined : `Enter ${min} to ${max} ${unit}`;
};
const phone = (v: string) => (v && !isE164Phone(v) ? "Enter a valid phone number" : undefined);
const email = (v: string) => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "Enter a valid email address" : undefined);

/** Overview tab (spec 6.5): two-column read cards, each with its own Edit. */
export function OverviewTab({ applicant, demand }: { applicant: ApplicantDetail; demand?: ApplicantDemand }) {
  const role = useRole();
  const can = useCan();
  const p = applicant.personal;
  const pv = p as unknown as Record<string, unknown>;
  const isCompany = role === "company";
  const canEdit = can("applicant.edit") && !p.cancelled;
  const update = useUpdateApplicant(applicant.applicant_id);
  const positionLabel = usePositionLabel();

  const savePersonal = (changed: Record<string, string | null>) =>
    update.mutateAsync({ personal: Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v ?? ""])) as Partial<ApplicantPersonal> });

  const personal: CardField[] = [
    { name: "first_name", label: "First name", required: true },
    { name: "middle_name", label: "Middle name" },
    { name: "last_name", label: "Last name", required: true },
    { name: "date_of_birth", label: "Date of birth", kind: "date", required: true, display: dateView },
    { name: "gender", label: "Gender", kind: "select", options: GENDERS, required: true, display: (v) => genderLabel(v as string) },
    { name: "nationality", label: "Nationality", kind: "nationality", required: true, display: (v) => nationalityLabel(v as string) },
    { name: "marital_status", label: "Marital status", kind: "select", options: MARITAL_STATUSES.map((m) => ({ value: m, label: humanize(m) })), display: (v) => (v ? humanize(v as string) : "—") },
    { name: "place_of_birth", label: "Place of birth" },
    ...(isCompany
      ? []
      : [
          { name: "father_name", label: "Father's name" },
          { name: "mother_name", label: "Mother's name" },
          { name: "spouse_name", label: "Spouse's name" },
        ]),
    { name: "height", label: "Height (ft)", inputMode: "decimal", validate: range(3, 8, "ft") },
    { name: "weight", label: "Weight (kg)", inputMode: "decimal", validate: range(30, 200, "kg") },
  ];

  if (isCompany) {
    // Company sees key personal data only: no contact, custody, agent or internal fields (spec 6.9).
    return (
      <div className="grid gap-5 lg:grid-cols-2">
        <EditableCard title="Personal" fields={personal} values={pv} canEdit={false} onSave={savePersonal} />
        <EditableCard
          title="Preferences"
          fields={[
            { name: "preferred_position", label: "Preferred position", display: (v) => positionLabel(v as string) },
            { name: "preferred_country", label: "Preferred country" },
            { name: "languages", label: "Languages", wide: true, display: (v) => ((v as string[] | undefined)?.length ? (v as string[]).join(", ") : "—") },
          ]}
          values={pv}
          canEdit={false}
          onSave={savePersonal}
        />
      </div>
    );
  }

  const ppState = expiryState(p.pp_expiration_date);
  const ppDate = parseDate(p.pp_expiration_date);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <EditableCard title="Personal" fields={personal} values={pv} canEdit={canEdit} onSave={savePersonal} />

        <EditableCard
          title="Passport"
          canEdit={canEdit}
          onSave={savePersonal}
          values={pv}
          fields={[
            { name: "pp_number", label: "Passport no", required: true, hint: "Changing it also moves stored documents.", display: (v) => <span className="tabular">{display(v as string)}</span> },
            { name: "pp_type", label: "Type" },
            { name: "pp_issue_date", label: "Issue date", kind: "date", required: true, display: dateView },
            {
              name: "pp_expiration_date",
              label: "Expiry date",
              kind: "date",
              required: true,
              validate: (v, all) => {
                const a = parseDate(all.pp_issue_date);
                const b = parseDate(v);
                return a && b && b <= a ? "Expiry must be after the issue date" : undefined;
              },
              display: (v) => (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="whitespace-nowrap">{formatDate(v as string)}</span>
                  {ppState === "expired" ? (
                    <Pill tone="red">Expired</Pill>
                  ) : ppState === "expiring" ? (
                    <Pill tone="amber">Under 6 months</Pill>
                  ) : ppDate ? (
                    <span className="text-xs whitespace-nowrap text-muted-foreground">{formatDistanceToNowStrict(ppDate)} left</span>
                  ) : null}
                </span>
              ),
            },
            { name: "pp_place_of_issue", label: "Place of issue" },
            { name: "pp_mrz_code", label: "MRZ", kind: "readonly", wide: true, display: (v) => <span className="font-mono text-xs break-all">{display(v as string)}</span> },
          ]}
        />

        <EditableCard
          title="Contact"
          canEdit={canEdit}
          onSave={savePersonal}
          values={pv}
          fields={[
            { name: "phone_primary", label: "Primary phone", kind: "phone", required: true, validate: phone, display: (v) => <span className="tabular">{display(v as string)}</span> },
            { name: "phone_secondary", label: "Secondary phone", kind: "phone", validate: phone, display: (v) => <span className="tabular">{display(v as string)}</span> },
            { name: "email", label: "Email", validate: email, wide: true },
            { name: "address", label: "Permanent address", wide: true },
            { name: "local_address", label: "Local address", wide: true },
          ]}
        />

        <EditableCard
          title="Recruitment"
          canEdit={canEdit}
          onSave={savePersonal}
          values={pv}
          fields={[
            { name: "preferred_position", label: "Preferred position", kind: "position", display: (v) => positionLabel(v as string) },
            { name: "preferred_country", label: "Preferred country", kind: "country" },
            { name: "applicant_category", label: "Category" },
            // One field for the agent, everywhere (spec 6.5 fix).
            { name: "referenced_by", label: "Agent / Referred by" },
            { name: "link1", label: "Video link 1", display: (v) => linkView(v) },
            { name: "link2", label: "Video link 2", display: (v) => linkView(v) },
            { name: "remarks", label: "Remarks", kind: "textarea", wide: true },
          ]}
        />

        <BoardingCard applicant={applicant} demand={demand} canEdit={canEdit} onSavePersonal={savePersonal} />
      </div>
      <OverviewSidebar applicant={applicant} />
    </div>
  );
}

function linkView(v: unknown) {
  const s = v as string | undefined;
  if (!s) return "—";
  return (
    <a href={s.startsWith("http") ? s : `https://${s}`} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline">
      {s.replace(/^https?:\/\//, "").slice(0, 40)}
    </a>
  );
}

/** Boarding (spec 6.5): trade, PP file no, SN, SE, LT and sticker (per demand). Custody lives in the sidebar. */
function BoardingCard({
  applicant,
  demand,
  canEdit,
  onSavePersonal,
}: {
  applicant: ApplicantDetail;
  demand?: ApplicantDemand;
  canEdit: boolean;
  onSavePersonal: (changed: Record<string, string | null>) => Promise<unknown>;
}) {
  const p = applicant.personal;
  const updateApp = useUpdateApplication(applicant.applicant_id);

  const values = { ...p, lt_number: demand?.lt_number, sticker_number: demand?.sticker_number } as Record<string, unknown>;

  const save = async (changed: Record<string, string | null>) => {
    const { lt_number, sticker_number, ...personal } = changed;
    const appFields = Object.fromEntries(Object.entries({ lt_number, sticker_number }).filter(([, v]) => v !== undefined));
    if (Object.keys(personal).length) await onSavePersonal(personal);
    if (demand && Object.keys(appFields).length) await updateApp.mutateAsync({ demandId: demand.demand_id, fields: appFields });
  };

  return (
    <EditableCard
      title="Boarding"
      className="lg:col-span-2"
      canEdit={canEdit}
      onSave={save}
      values={values}
      fields={[
        { name: "trade", label: "Trade" },
        { name: "pp_file_no", label: "PP file no" },
        { name: "sn_number", label: "SN" },
        { name: "se_number", label: "SE" },
        ...(demand
          ? [
              { name: "lt_number", label: "LT number", hint: `For ${demand.demand_title || "this demand"}` },
              { name: "sticker_number", label: "Sticker no", hint: `For ${demand.demand_title || "this demand"}` },
            ]
          : []),
      ]}
    />
  );
}

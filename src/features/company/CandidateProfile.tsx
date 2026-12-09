import type { ReactNode } from "react";
import { differenceInMonths } from "date-fns";
import { Briefcase, GraduationCap, Languages } from "lucide-react";
import { useApplicant } from "@/api/queries";
import type { ApplicantDetail } from "@/api/types";
import { Avatar } from "@/components/ui/avatar";
import { EntityDrawer, FieldList } from "@/components/shared/EntityDrawer";
import { Pill } from "@/components/shared/Pills";
import { genderLabel, nationalityLabel } from "@/features/applicants/model";
import { useDemandPositionLabel } from "@/features/demands/model";
import { ageFrom, display, formatDate, parseDate } from "@/lib/format";
import { humanize } from "@/lib/utils";
import { CvButton, DecisionButtons, RevokeButton } from "./CandidateCard";
import { DECISION_META, candidateName, countryName, decisionOf, experienceSummary, formatDuration, usePhotoUrl } from "./candidate";
import type { CandidateEntry } from "./portfolio";

/**
 * Read-only candidate view for Company (spec 6.9 "Candidate view"): hiring-relevant facts only.
 * Never shown: passport and contact details, family names, address, payment, custody, agency or agent,
 * internal remarks. Everything comes from the cached GET /applicants/{id}.
 */
export function CandidateDrawer({ entry, onClose }: { entry: CandidateEntry | null; onClose: () => void }) {
  const q = useApplicant(entry?.applicant.applicant_id, { enabled: Boolean(entry) });
  const detail = q.data;
  const name = entry ? candidateName(entry.applicant, detail) : "";
  return (
    <EntityDrawer
      open={Boolean(entry)}
      onOpenChange={(o) => !o && onClose()}
      title={name}
      subtitle={detail ? facts(detail).join(" · ") : undefined}
      fullPageHref={entry ? `/applicants/${entry.applicant.applicant_id}` : undefined}
      fullPageLabel="Full page"
      isLoading={q.isLoading}
      error={q.error}
      onRetry={() => q.refetch()}
      header={entry && detail ? <CandidateHeader entry={entry} detail={detail} /> : undefined}
      actions={
        entry && detail ? (
          <>
            <CvButton applicantId={entry.applicant.applicant_id} name={name} label="Download CV" className="mr-auto" />
            <RevokeButton entry={entry} name={name} />
            <DecisionButtons entry={entry} name={name} withdrawn={Boolean(detail.personal.cancelled)} size="md" />
          </>
        ) : undefined
      }
    >
      {detail && <CandidateBody detail={detail} />}
    </EntityDrawer>
  );
}

function facts(d: ApplicantDetail) {
  const age = ageFrom(d.personal.date_of_birth);
  return [age != null ? `${age} yrs` : null, nationalityLabel(d.personal.nationality), d.personal.gender ? genderLabel(d.personal.gender) : null].filter(
    (x): x is string => Boolean(x && x !== "—"),
  );
}

/** Photo, position on this demand and the company's decision. */
export function CandidateHeader({ entry, detail }: { entry: CandidateEntry; detail: ApplicantDetail }) {
  const photo = usePhotoUrl(detail);
  const label = useDemandPositionLabel();
  const position = entry.demand.positions.find((p) => p.demand_position_id === entry.applicant.demand_position_id);
  const decision = decisionOf(entry.applicant.selection, entry.demand.status);
  const name = candidateName(entry.applicant, detail);
  const exp = experienceSummary(detail);
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} src={photo} className="size-20 text-xl" />
      <div className="min-w-0 space-y-1.5">
        <p className="truncate text-sm text-muted-foreground">{entry.demand.title || "Demand"}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex h-6 items-center rounded-full bg-muted px-2 text-xs">{position ? label(position) : "Position not set"}</span>
          {detail.personal.cancelled || entry.applicant.cancelled ? (
            <Pill tone="grey">Withdrawn</Pill>
          ) : (
            <Pill tone={DECISION_META[decision].tone} strike={decision === "REVOKED"}>
              {DECISION_META[decision].label}
            </Pill>
          )}
        </div>
        {exp && (
          <p className="text-sm">
            <span className="font-medium">{exp.total ?? `${exp.jobs} jobs`} experience</span>
            {exp.abroad && <span className="text-muted-foreground"> · {exp.abroad}</span>}
          </p>
        )}
      </div>
    </div>
  );
}

const MARITAL: Record<string, string> = { SINGLE: "Single", MARRIED: "Married", DIVORCED: "Divorced", WIDOWED: "Widowed" };

/** The read-only sections. Used by the drawer and by the full candidate page. */
export function CandidateBody({ detail }: { detail: ApplicantDetail }) {
  const p = detail.personal;
  const age = ageFrom(p.date_of_birth);
  const jobs = [...(p.work_experiences ?? [])]
    .filter((e) => e.company || e.position)
    .sort((a, b) => (b.end_date ?? "9999").localeCompare(a.end_date ?? "9999"));
  const schools = (p.educations ?? []).filter((e) => e.school || e.level);
  const languages = (p.languages ?? []).filter(Boolean);

  return (
    <div className="space-y-6">
      <Section title="Personal">
        <FieldList
          items={[
            { label: "Age", value: age != null ? `${age} years` : "—" },
            { label: "Date of birth", value: formatDate(p.date_of_birth) },
            { label: "Gender", value: genderLabel(p.gender) },
            { label: "Nationality", value: nationalityLabel(p.nationality) },
            { label: "Marital status", value: p.marital_status ? (MARITAL[p.marital_status] ?? humanize(p.marital_status)) : "—" },
            { label: "Height", value: p.height ? `${p.height} ft` : "—" },
            { label: "Weight", value: p.weight ? `${p.weight} kg` : "—" },
          ]}
        />
      </Section>

      <Section title="Work experience" icon={<Briefcase />}>
        {jobs.length ? (
          <ol className="space-y-3">
            {jobs.map((e, i) => {
              const start = parseDate(e.start_date);
              const end = parseDate(e.end_date);
              const dur = start ? formatDuration(differenceInMonths(end ?? new Date(), start)) : null;
              return (
                <li key={i} className="rounded-md border px-3 py-2.5">
                  <p className="text-sm font-medium">{display(e.position)}</p>
                  <p className="text-sm text-muted-foreground">{[e.company, countryName(e.country)].filter(Boolean).join(" · ") || "—"}</p>
                  <p className="tabular text-xs text-muted-foreground">
                    {[start ? `${formatDate(start)} to ${end ? formatDate(end) : "now"}` : null, dur].filter(Boolean).join(" · ") || "Dates not given"}
                  </p>
                </li>
              );
            })}
          </ol>
        ) : (
          <Muted>No work experience listed.</Muted>
        )}
      </Section>

      <Section title="Education" icon={<GraduationCap />}>
        {schools.length ? (
          <ul className="space-y-2">
            {schools.map((e, i) => (
              <li key={i} className="text-sm">
                <span className="font-medium">{display(e.level)}</span>
                <span className="text-muted-foreground"> · {[e.school, e.year].filter(Boolean).join(", ") || "—"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Muted>No education listed.</Muted>
        )}
      </Section>

      <Section title="Languages" icon={<Languages />}>
        {languages.length ? (
          <div className="flex flex-wrap gap-1.5">
            {languages.map((l) => (
              <span key={l} className="inline-flex h-6 items-center rounded-full bg-muted px-2.5 text-xs">
                {l}
              </span>
            ))}
          </div>
        ) : (
          <Muted>No languages listed.</Muted>
        )}
      </Section>
    </div>
  );
}

function Section({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}

const Muted = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

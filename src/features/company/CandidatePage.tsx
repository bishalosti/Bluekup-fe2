import { Link, useParams } from "react-router";
import { ArrowUpRight } from "lucide-react";
import { useApplicant } from "@/api/queries";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Pill } from "@/components/shared/Pills";
import { ErrorState, NoAccess } from "@/components/shared/States";
import { genderLabel, nationalityLabel } from "@/features/applicants/model";
import { DocumentsTab } from "@/features/applicants/profile/DocumentsTab";
import { useDemandPositionLabel } from "@/features/demands/model";
import { ageFrom } from "@/lib/format";
import { CvButton, DecisionButtons, RevokeButton } from "./CandidateCard";
import { CandidateBody } from "./CandidateProfile";
import { DECISION_META, candidateName, decisionOf, usePhotoUrl } from "./candidate";
import { useCandidateScope, type CandidateEntry } from "./portfolio";

/**
 * Full candidate page for Company: where /applicants/{id} deep links land.
 * Route guard F18: the applicant must be on one of the company's own demands. That is checked from the
 * company's demand details first; GET /applicants/{id} is only called once it passes, because the API does
 * not enforce this yet (B1).
 */
export default function CandidatePage() {
  const { applicantId } = useParams();
  const scope = useCandidateScope(applicantId);
  const q = useApplicant(applicantId, { enabled: scope.allowed });

  if (scope.isLoading) return <PageSkeleton />;
  if (scope.error) return <ErrorState error={scope.error} onRetry={scope.refetch} />;
  if (!scope.allowed) return <NoAccess description="This candidate is not on any of your demands. Candidates appear here once the agency puts them forward for one of them." />;
  if (q.isLoading) return <PageSkeleton />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const detail = q.data;
  const p = detail.personal;
  const name = candidateName(scope.entries[0].applicant, detail);
  const age = ageFrom(p.date_of_birth);
  const facts = [age != null ? `${age} yrs` : null, nationalityLabel(p.nationality), p.gender ? genderLabel(p.gender) : null].filter((x) => x && x !== "—");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <PhotoAvatar detail={detail} name={name} />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[22px] font-semibold tracking-[-0.02em]">{name}</h1>
              {p.cancelled && <Pill tone="grey">Withdrawn</Pill>}
            </div>
            <p className="text-sm text-muted-foreground">{facts.join(" · ")}</p>
          </div>
        </div>
        <CvButton applicantId={detail.applicant_id} name={name} label="Download CV" className="self-start sm:self-auto" />
      </div>

      <section aria-labelledby="on-demands" className="space-y-2">
        <h2 id="on-demands" className="text-[13px] font-semibold text-muted-foreground">
          On your demands
        </h2>
        <div className="space-y-2">
          {scope.entries.map((e) => (
            <DemandDecision key={e.demand.demand_id} entry={e} name={name} withdrawn={Boolean(p.cancelled)} />
          ))}
        </div>
      </section>

      <Card className="p-5">
        <CandidateBody detail={detail} />
      </Card>

      {/* Download only: upload and delete are staff actions, so they never show for Company. */}
      <DocumentsTab applicant={detail} />
    </div>
  );
}

function PhotoAvatar({ detail, name }: { detail: Parameters<typeof usePhotoUrl>[0]; name: string }) {
  const photo = usePhotoUrl(detail);
  return <Avatar name={name} src={photo} className="size-16 text-lg" />;
}

function DemandDecision({ entry, name, withdrawn }: { entry: CandidateEntry; name: string; withdrawn: boolean }) {
  const label = useDemandPositionLabel();
  const position = entry.demand.positions.find((p) => p.demand_position_id === entry.applicant.demand_position_id);
  const decision = decisionOf(entry.applicant.selection, entry.demand.status);
  const out = withdrawn || entry.applicant.cancelled;
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <Link to={`/demands/${entry.demand.demand_id}`} className="group inline-flex items-center gap-1 font-medium hover:underline">
          <span className="truncate">{entry.demand.title || "Demand"}</span>
          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex h-6 items-center rounded-full bg-muted px-2 text-xs">{position ? label(position) : "Position not set"}</span>
          {out ? (
            <Pill tone="grey">Withdrawn</Pill>
          ) : (
            <Pill tone={DECISION_META[decision].tone} strike={decision === "REVOKED"}>
              {DECISION_META[decision].label}
            </Pill>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <RevokeButton entry={entry} name={name} />
        <DecisionButtons entry={entry} name={name} withdrawn={withdrawn} />
      </div>
    </Card>
  );
}

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-5" aria-busy aria-label="Loading candidate">
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <Skeleton className="h-20 w-full rounded-[var(--radius-card)]" />
      <Skeleton className="h-64 w-full rounded-[var(--radius-card)]" />
    </div>
  );
}

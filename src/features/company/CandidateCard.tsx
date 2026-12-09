import { Link } from "react-router";
import { Briefcase, Check, Download, Eye, FileText, Loader2, MoreHorizontal, Undo2, X } from "lucide-react";
import { useApplicant } from "@/api/queries";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Pill } from "@/components/shared/Pills";
import { nationalityLabel } from "@/features/applicants/model";
import { useDemandPositionLabel } from "@/features/demands/model";
import { ageFrom } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  DECISION_META,
  candidateName,
  decisionOf,
  experienceSummary,
  useCanDecide,
  useCvDownload,
  useDecide,
  usePhotoUrl,
  useSeen,
} from "./candidate";
import type { CandidateEntry } from "./portfolio";

/**
 * One candidate on a Company demand (spec 6.9): photo, name, age, nationality, position, experience summary,
 * CV download, and Select / Reject right on the card (Revoke in the menu).
 * The applicant detail loads when the card scrolls into view, then the drawer reuses that cache.
 */
export function CandidateCard({
  entry,
  onOpen,
  showDemand,
}: {
  entry: CandidateEntry;
  onOpen: (entry: CandidateEntry) => void;
  showDemand?: boolean;
}) {
  const { applicant: a, demand } = entry;
  const [ref, seen] = useSeen<HTMLDivElement>();
  const q = useApplicant(a.applicant_id, { enabled: seen });
  const detail = q.data;
  const photo = usePhotoUrl(detail);
  const positionLabel = useDemandPositionLabel();
  const position = demand.positions.find((p) => p.demand_position_id === a.demand_position_id);
  const name = candidateName(a, detail);
  const age = ageFrom(detail?.personal.date_of_birth);
  const exp = experienceSummary(detail);
  const decision = decisionOf(a.selection, demand.status);
  const withdrawn = Boolean(a.cancelled || detail?.personal.cancelled);

  return (
    <Card
      ref={ref}
      className={cn(
        // min-w-0: grid items otherwise grow to fit long titles and overflow on phones.
        "flex min-w-0 flex-col gap-3 p-4 transition-shadow duration-150 hover:shadow-soft",
        decision === "SELECTED" && !withdrawn && "ring-1 ring-status-green-dot/50",
        withdrawn && "opacity-75",
      )}
    >
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => onOpen(entry)} className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" aria-label={`View ${name}`}>
          <Avatar name={name} src={photo} className="size-14 text-base" />
        </button>
        <div className="min-w-0 flex-1 space-y-1">
          <button
            type="button"
            onClick={() => onOpen(entry)}
            className="block max-w-full truncate text-left text-[15px] font-semibold hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {name}
          </button>
          <div className="truncate text-sm text-muted-foreground">
            {detail ? (
              [age != null ? `${age} yrs` : null, nationalityLabel(detail.personal.nationality)].filter((x) => x && x !== "—").join(" · ") || "—"
            ) : q.error ? (
              "Details unavailable"
            ) : (
              <Skeleton className="mt-1 h-3.5 w-28" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="inline-flex h-6 max-w-full items-center truncate rounded-full bg-muted px-2 text-xs">
              {position ? positionLabel(position) : "Position not set"}
            </span>
            {withdrawn ? (
              <Pill tone="grey">Withdrawn</Pill>
            ) : (
              <Pill tone={DECISION_META[decision].tone} strike={decision === "REVOKED"}>
                {DECISION_META[decision].label}
              </Pill>
            )}
          </div>
        </div>
        <CardMenu entry={entry} name={name} onOpen={onOpen} />
      </div>

      <div className="min-h-10 space-y-0.5 text-sm">
        {detail ? (
          exp ? (
            <>
              <p className="flex items-start gap-1.5">
                <Briefcase className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  <span className="font-medium">{exp.total ?? `${exp.jobs} job${exp.jobs > 1 ? "s" : ""}`}</span>
                  {exp.abroad && <span className="text-muted-foreground"> · {exp.abroad}</span>}
                </span>
              </p>
              {exp.latest && <p className="truncate pl-5 text-muted-foreground">Last: {exp.latest}</p>}
            </>
          ) : (
            <p className="text-muted-foreground">No work experience listed</p>
          )
        ) : q.error ? null : (
          <>
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-1.5 h-3.5 w-52" />
          </>
        )}
        {showDemand && (
          <Link to={`/demands/${demand.demand_id}`} className="block truncate pt-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
            {demand.title || "Demand"}
          </Link>
        )}
      </div>

      <div className="mt-auto flex items-center gap-2 border-t pt-3">
        <DecisionButtons entry={entry} name={name} withdrawn={withdrawn} />
        <CvButton applicantId={a.applicant_id} name={name} className="ml-auto" />
      </div>
    </Card>
  );
}

/** Select and Reject, one tap each. The current decision shows as pressed. */
export function DecisionButtons({ entry, name, withdrawn, size = "sm" }: { entry: CandidateEntry; name: string; withdrawn?: boolean; size?: "sm" | "md" }) {
  const { applicant: a, demand } = entry;
  const decide = useDecide();
  const allowed = useCanDecide(a, demand.status) && !withdrawn;
  const sel = a.selection;
  const vars = { applicantId: a.applicant_id, demandId: demand.demand_id, name, previous: sel ?? null };
  const closedHint = withdrawn ? "This candidate was withdrawn by the agency" : demand.status !== "ACTIVE" ? "This demand is closed" : undefined;

  return (
    <div className="flex items-center gap-2" title={allowed ? undefined : closedHint}>
      <Button
        size={size}
        aria-pressed={sel === "SELECTED"}
        disabled={!allowed}
        onClick={() => sel !== "SELECTED" && decide.mutate({ ...vars, selection: "SELECTED" })}
        className={cn(sel === "SELECTED" && "border-status-green-dot/40 bg-status-green-bg text-status-green-fg hover:bg-status-green-bg")}
      >
        <Check /> {sel === "SELECTED" ? "Selected" : "Select"}
      </Button>
      <Button
        size={size}
        aria-pressed={sel === "REJECTED"}
        disabled={!allowed}
        onClick={() => sel !== "REJECTED" && decide.mutate({ ...vars, selection: "REJECTED" })}
        className={cn(sel === "REJECTED" && "border-status-red-dot/40 bg-status-red-bg text-status-red-fg hover:bg-status-red-bg")}
      >
        <X /> {sel === "REJECTED" ? "Rejected" : "Reject"}
      </Button>
    </div>
  );
}

/** Revoke a selection (drawer and candidate page; the card has it in its menu). */
export function RevokeButton({ entry, name }: { entry: CandidateEntry; name: string }) {
  const { applicant: a, demand } = entry;
  const decide = useDecide();
  const allowed = useCanDecide(a, demand.status);
  if (a.selection !== "SELECTED" || !allowed) return null;
  return (
    <Button
      variant="destructive-ghost"
      size="sm"
      onClick={() => decide.mutate({ applicantId: a.applicant_id, demandId: demand.demand_id, name, selection: "REVOKED", previous: a.selection })}
    >
      <Undo2 /> Revoke
    </Button>
  );
}

function CardMenu({ entry, name, onOpen }: { entry: CandidateEntry; name: string; onOpen: (e: CandidateEntry) => void }) {
  const { applicant: a, demand } = entry;
  const decide = useDecide();
  const canDecide = useCanDecide(a, demand.status);
  const cv = useCvDownload();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="-mr-1.5 -mt-1 shrink-0" aria-label={`More for ${name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => onOpen(entry)}>
          <Eye /> View profile
        </DropdownMenuItem>
        <CvMenuItems applicantId={a.applicant_id} name={name} cv={cv} />
        {a.selection === "SELECTED" && canDecide && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              destructive
              onSelect={() => decide.mutate({ applicantId: a.applicant_id, demandId: demand.demand_id, name, selection: "REVOKED", previous: a.selection })}
            >
              <Undo2 /> Revoke selection
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CvMenuItems({ applicantId, name, cv }: { applicantId: string; name: string; cv: ReturnType<typeof useCvDownload> }) {
  if (cv.templates.length <= 1) {
    const t = cv.templates[0];
    return (
      <DropdownMenuItem disabled={!t} onSelect={() => t && void cv.download(applicantId, name, t)}>
        <Download /> {t ? "Download CV" : "No CV template yet"}
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Download /> Download CV
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-52">
        {cv.templates.map((t) => (
          <DropdownMenuItem key={t.cv_id} onSelect={() => void cv.download(applicantId, name, t)}>
            <FileText /> {t.cv_name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** CV download button: one tap with a single template, otherwise pick the template. */
export function CvButton({ applicantId, name, className, label = "CV" }: { applicantId: string; name: string; className?: string; label?: string }) {
  const cv = useCvDownload();
  const busy = cv.busy === applicantId;
  const icon = busy ? <Loader2 className="animate-spin" /> : <Download />;
  if (cv.loading)
    return (
      <Button size="sm" variant="ghost" className={className} disabled>
        {icon} {label}
      </Button>
    );
  if (cv.templates.length <= 1) {
    const t = cv.templates[0];
    return (
      <Button
        size="sm"
        variant="ghost"
        className={className}
        disabled={!t || busy}
        title={t ? undefined : "No CV template yet. The agency can add one."}
        aria-label={`Download CV for ${name}`}
        onClick={() => t && void cv.download(applicantId, name, t)}
      >
        {icon} {label}
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="ghost" className={className} disabled={busy} aria-label={`Download CV for ${name}`}>
          {icon} {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Choose a CV format</DropdownMenuLabel>
        {cv.templates.map((t) => (
          <DropdownMenuItem key={t.cv_id} onSelect={() => void cv.download(applicantId, name, t)}>
            <FileText /> {t.cv_name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function CandidateCardSkeleton() {
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <Skeleton className="size-14 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-5 w-32 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-4 w-44" />
      <div className="flex gap-2 border-t pt-3">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-20" />
      </div>
    </Card>
  );
}

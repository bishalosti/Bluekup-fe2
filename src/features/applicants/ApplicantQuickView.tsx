import { useState } from "react";
import { cn } from "@/lib/utils";
import { Link } from "react-router";
import { Briefcase } from "lucide-react";
import { useApplicant } from "@/api/queries";
import { useCan } from "@/auth/useCan";
import { useRole } from "@/auth/session";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EntityDrawer, FieldList } from "@/components/shared/EntityDrawer";
import { Pill, SelectionPill, StatusPill } from "@/components/shared/Pills";
import { ageFrom, display, formatDate } from "@/lib/format";
import { AddToDemandDialog } from "./AddToDemandDialog";
import { CvMenuButton } from "./CvMenu";
import { usePhotoUrl } from "./photo";
import { agencyLabel, expiryState, fullName, genderLabel, nationalityLabel, usePositionLabel } from "./model";

/** Quick view (spec 6.3): key facts, current demands and quick actions, without leaving the list. */
/** `demandId` opens the quick view on that demand (calendar, spec 6.10): it is listed first and highlighted. */
export function ApplicantQuickView({ applicantId, demandId, onClose }: { applicantId: string | null; demandId?: string | null; onClose: () => void }) {
  const q = useApplicant(applicantId ?? undefined);
  const can = useCan();
  const role = useRole();
  const positionLabel = usePositionLabel();
  const [adding, setAdding] = useState(false);
  const a = q.data;
  const p = a?.personal;
  const name = fullName(p) || "Applicant";
  const age = ageFrom(p?.date_of_birth);
  const pp = expiryState(p?.pp_expiration_date);
  const photo = usePhotoUrl(a);

  return (
    <>
      <EntityDrawer
        open={Boolean(applicantId)}
        onOpenChange={(o) => !o && onClose()}
        title={name}
        subtitle={p ? <span className="tabular">{p.pp_number}</span> : undefined}
        fullPageHref={applicantId ? `/applicants/${applicantId}` : undefined}
        fullPageLabel="Open full profile"
        isLoading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        header={
          p && (
            <div className="flex items-center gap-4">
              <Avatar name={name} src={photo} className="size-14 text-base ring-1 ring-border" />
              <div className="min-w-0 space-y-1.5">
                <p className="text-sm text-muted-foreground">
                  {[nationalityLabel(p.nationality), age != null ? `${age} yrs` : null, genderLabel(p.gender)].filter((x) => x && x !== "—").join(" · ")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {role !== "company" && <Pill tone="grey" dot={false}>{agencyLabel(p.agency_name)}</Pill>}
                  {p.cancelled && <Pill tone="red">Cancelled</Pill>}
                  {pp === "expired" && <Pill tone="red">Passport expired</Pill>}
                  {pp === "expiring" && <Pill tone="amber">Passport expiring</Pill>}
                </div>
              </div>
            </div>
          )
        }
        actions={
          a && (
            <>
              {can("application.add") && !p?.cancelled && (
                <Button onClick={() => setAdding(true)}>
                  <Briefcase /> Add to demand
                </Button>
              )}
              <CvMenuButton applicantId={a.applicant_id} applicantName={name} />
              <Button variant="primary" asChild>
                <Link to={`/applicants/${a.applicant_id}`}>Open full profile</Link>
              </Button>
            </>
          )
        }
      >
        {a && p && (
          <div className="space-y-6">
            <FieldList
              items={[
                { label: "Passport expiry", value: <span className={pp === "expired" ? "text-destructive" : pp === "expiring" ? "text-status-amber-fg" : undefined}>{formatDate(p.pp_expiration_date)}</span> },
                { label: "Date of birth", value: formatDate(p.date_of_birth) },
                ...(role !== "company"
                  ? [
                      { label: "Phone", value: <span className="tabular">{display(p.phone_primary)}</span> },
                      { label: "Email", value: display(p.email) },
                    ]
                  : []),
                { label: "Preferred position", value: positionLabel(p.preferred_position) },
                { label: "Preferred country", value: display(p.preferred_country) },
              ]}
            />

            <div className="space-y-2">
              <h3 className="text-xs font-medium text-muted-foreground">Demands</h3>
              {a.demands.length === 0 ? (
                <p className="rounded-[var(--radius-control)] border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">Not on any demand yet.</p>
              ) : (
                <ul className="divide-y rounded-[var(--radius-card)] border">
                  {[...a.demands].sort((x, y) => Number(y.demand_id === demandId) - Number(x.demand_id === demandId)).map((d) => (
                    <li
                      key={d.demand_id}
                      aria-current={d.demand_id === demandId || undefined}
                      className={cn("flex items-center gap-3 px-3 py-2.5", d.demand_id === demandId && "bg-primary-soft/50 first:rounded-t-[var(--radius-card)]")}
                    >
                      <div className="min-w-0 flex-1">
                        <Link to={`/demands/${d.demand_id}`} className="block truncate text-sm font-medium hover:underline">
                          {d.demand_title || "Demand"}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">{[display(d.country), positionLabel(d.position_id)].filter((x) => x !== "—").join(" · ")}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusPill status={d.status} />
                        <SelectionPill selection={d.selection} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </EntityDrawer>
      {a && p && (
        <AddToDemandDialog
          open={adding}
          onOpenChange={setAdding}
          targets={[{ applicant_id: a.applicant_id, name, pp_expiration_date: p.pp_expiration_date ?? null, demands: a.demands }]}
        />
      )}
    </>
  );
}

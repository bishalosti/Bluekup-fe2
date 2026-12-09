import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { Ban, Briefcase, Check, ChevronDown, Copy, Loader2, MoreHorizontal, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { isApiError } from "@/api/client";
import { useApplicant } from "@/api/queries";
import { useRole, useSessionUser } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
import { Pill, StatusPill, TrcPill } from "@/components/shared/Pills";
import { ErrorState } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { ageFrom } from "@/lib/format";
import { AddToDemandDialog } from "../AddToDemandDialog";
import { CancelApplicantDialog } from "../CancelApplicantDialog";
import { useUpdateApplicant } from "../mutations";
import { CvMenuButton } from "../CvMenu";
import { DeleteApplicantDialog } from "../DeleteApplicantDialog";
import { agencyLabel, currentDemand, fullName, genderLabel, nationalityLabel, usePositionLabel } from "../model";
import { PaymentControl, SelectionControl } from "./Controls";
import { DemandsTab } from "./DemandsTab";
import { DocumentsTab } from "./DocumentsTab";
import { EducationTab } from "./EducationTab";
import { EventsTab } from "./EventsTab";
import { OverviewTab } from "./OverviewTab";
import { StatusDialog } from "./StatusDialog";
import { TimelineTab } from "./TimelineTab";
import { ProfilePhoto } from "./ProfilePhoto";

/**
 * Applicant profile (spec 6.5). GET /applicants/{id} once; every tab reads that cache.
 * Timeline and Documents load their own data only when first opened (tabs unmount when hidden).
 */
export default function ApplicantProfile() {
  const { applicantId } = useParams();
  const q = useApplicant(applicantId);
  const role = useRole();
  const user = useSessionUser();
  const can = useCan();
  const url = useUrlState();
  const navigate = useNavigate();
  const positionLabel = usePositionLabel();

  const [statusFor, setStatusFor] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const reactivate = useUpdateApplicant(applicantId ?? "");

  if (q.isLoading) return <ProfileSkeleton />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const a = q.data;
  const p = a.personal;
  const name = fullName(p) || "Applicant";
  const isCompany = role === "company";
  const cancelled = Boolean(p.cancelled);

  // Payment and TRC are per demand: the strip shows the chosen demand, never applicant-level values (spec 6.5).
  const selectedId = url.get("demand");
  const demand = a.demands.find((d) => d.demand_id === selectedId) ?? currentDemand(a.demands);

  const tabs: { id: string; label: string; show: boolean; render: () => ReactNode }[] = [
    { id: "overview", label: "Overview", show: true, render: () => <OverviewTab applicant={a} demand={demand} /> },
    {
      id: "demands",
      label: `Demands${a.demands.length ? ` (${a.demands.length})` : ""}`,
      show: true,
      render: () => <DemandsTab applicant={a} onAddToDemand={() => setAdding(true)} onUpdateStatus={(id) => setStatusFor(id)} />,
    },
    { id: "timeline", label: "Timeline", show: !isCompany, render: () => <TimelineTab applicant={a} /> },
    // Company: download only (the API limits it to applicants on the company's own demands).
    { id: "documents", label: "Documents", show: true, render: () => <DocumentsTab applicant={a} /> },
    { id: "education", label: "Education and experience", show: true, render: () => <EducationTab applicant={a} /> },
    { id: "events", label: "Events", show: can("events.view"), render: () => <EventsTab applicant={a} /> },
  ];
  const visible = tabs.filter((t) => t.show);
  const tab = visible.find((t) => t.id === url.get("tab"))?.id ?? "overview";

  const age = ageFrom(p.date_of_birth);
  const canUpdateStatus = can("application.edit") && a.demands.length > 0 && !cancelled;
  const custody = p.passport_collection_info?.passport_status;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          {/* The photo is the applicant's profile.JPG file; staff click it to upload a new one. */}
          <ProfilePhoto applicant={a} name={name} canUpload={can("applicant.documents.upload") && !cancelled && (role !== "agency" || (!!user?.agencyId && user.agencyId === p.agency_id))} />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[22px] font-semibold tracking-[-0.02em]">{name}</h1>
              {cancelled && <Pill tone="red">Cancelled</Pill>}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <CopyPassport value={p.pp_number} />
              <span>{nationalityLabel(p.nationality)}</span>
              {age != null && <span>{age} yrs</span>}
              {p.gender && <span>{genderLabel(p.gender)}</span>}
              {!isCompany && <span>{agencyLabel(p.agency_name)}</span>}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <CvMenuButton applicantId={a.applicant_id} applicantName={name} />
          {(can("application.add") || can("applicant.cancel") || can("applicant.delete")) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-48">
                {can("application.add") && !cancelled && (
                  <DropdownMenuItem onSelect={() => setAdding(true)}>
                    <Briefcase /> Add to demand
                  </DropdownMenuItem>
                )}
                {can("applicant.cancel") && !cancelled && (
                  <DropdownMenuItem onSelect={() => setCancelling(true)}>
                    <Ban /> Cancel applicant
                  </DropdownMenuItem>
                )}
                {can("applicant.delete") && (
                  <>
                    {((can("application.add") || can("applicant.cancel")) && !cancelled) && <DropdownMenuSeparator />}
                    <DropdownMenuItem destructive onSelect={() => setDeleting(true)}>
                      <Trash2 /> Delete applicant
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {canUpdateStatus && (
            <Button variant="primary" onClick={() => setStatusFor(demand?.demand_id ?? a.demands[0].demand_id)}>
              <RefreshCw /> Update status
            </Button>
          )}
        </div>
      </div>

      {cancelled && (
        <div role="note" className="flex items-start gap-3 rounded-[var(--radius-card)] border border-status-red-dot/30 bg-status-red-bg px-4 py-3 text-status-red-fg">
          <Ban className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 text-sm">
            <p className="font-medium">This applicant is cancelled</p>
            <p className="break-words opacity-90">{p.cancelled_remarks?.trim() || "No reason was recorded."}</p>
          </div>
          {can("applicant.cancel") && (
            <Button
              size="sm"
              className="ml-auto shrink-0"
              disabled={reactivate.isPending}
              onClick={() =>
                reactivate.mutate(
                  { personal: { cancelled: false, cancelled_remarks: null } },
                  {
                    onSuccess: () => toast.success(`${name} reactivated`),
                    onError: (e) => toast.error(isApiError(e) ? e.message : "Could not reactivate. Try again."),
                  },
                )
              }
            >
              {reactivate.isPending ? <Loader2 className="animate-spin" /> : <RotateCcw />} Reactivate
            </Button>
          )}
        </div>
      )}

      {/* Summary strip */}
      <Card className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] overflow-hidden">
        <StripItem label="Demand" className="col-span-2">
          {a.demands.length === 0 ? (
            <span className="text-sm text-muted-foreground">Not on a demand</span>
          ) : a.demands.length === 1 ? (
            <span className="truncate text-sm font-medium">{demand?.demand_title || "Demand"}</span>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger className="-mx-1 flex min-w-0 items-center gap-1 rounded px-1 text-left text-sm font-medium hover:bg-accent">
                <span className="truncate">{demand?.demand_title || "Demand"}</span>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-72">
                <DropdownMenuLabel>Show details for</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={demand?.demand_id} onValueChange={(v) => url.set({ demand: v })}>
                  {a.demands.map((d) => (
                    <DropdownMenuRadioItem key={d.demand_id} value={d.demand_id}>
                      <span className="truncate">{d.demand_title || "Demand"}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {demand && <span className="truncate text-xs text-muted-foreground">{positionLabel(demand.position_id)}</span>}
        </StripItem>
        <StripItem label="Status">{demand ? <StatusPill status={demand.status} onClick={canUpdateStatus ? () => setStatusFor(demand.demand_id) : undefined} /> : <Dash />}</StripItem>
        <StripItem label="Selection">{demand ? <SelectionControl applicantId={a.applicant_id} demand={demand} disabled={cancelled} /> : <Dash />}</StripItem>
        {!isCompany && (
          <>
            <StripItem label="Payment">{demand ? <PaymentControl applicantId={a.applicant_id} demand={demand} disabled={cancelled} /> : <Dash />}</StripItem>
            <StripItem label="TRC">{demand ? <TrcPill status={demand.trc_status} /> : <Dash />}</StripItem>
            <StripItem label="Passport custody">
              {custody === "COLLECTED" ? <Pill tone="blue">With agency</Pill> : custody === "RELEASED" ? <Pill tone="green">Released</Pill> : <Pill tone="grey">Not collected</Pill>}
            </StripItem>
          </>
        )}
      </Card>

      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v === "overview" ? null : v })}>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className="min-w-max">
            {visible.map((t) => (
              <TabsTrigger key={t.id} value={t.id}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {visible.map((t) => (
          <TabsContent key={t.id} value={t.id}>
            {tab === t.id && t.render()}
          </TabsContent>
        ))}
      </Tabs>

      {statusFor && (
        <StatusDialog open onOpenChange={(o) => !o && setStatusFor(null)} applicantId={a.applicant_id} demands={a.demands} initialDemandId={statusFor} />
      )}
      <AddToDemandDialog
        open={adding}
        onOpenChange={setAdding}
        targets={[{ applicant_id: a.applicant_id, name, pp_expiration_date: p.pp_expiration_date ?? null, demands: a.demands }]}
      />
      <CancelApplicantDialog applicantId={a.applicant_id} name={name} open={cancelling} onOpenChange={setCancelling} />
      <DeleteApplicantDialog
        open={deleting}
        onOpenChange={setDeleting}
        targets={[{ applicant_id: a.applicant_id, name, pp_number: p.pp_number }]}
        onDeleted={() => navigate("/applicants", { replace: true })}
      />
    </div>
  );
}

function StripItem({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-col justify-start gap-1.5 px-4 py-3.5 shadow-[1px_0_0_var(--border),0_1px_0_var(--border)] ${className ?? ""}`}>
      <span className="truncate text-xs whitespace-nowrap text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-col items-start gap-0.5 whitespace-nowrap">{children}</div>
    </div>
  );
}

const Dash = () => <span className="text-sm text-muted-foreground">—</span>;

function CopyPassport({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Tooltip content={copied ? "Copied" : "Copy passport no"}>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="tabular inline-flex items-center gap-1 rounded px-1 -mx-1 font-medium text-foreground hover:bg-accent"
      >
        {value}
        {copied ? <Check className="size-3.5 text-status-green-fg" /> : <Copy className="size-3.5 text-muted-foreground" />}
      </button>
    </Tooltip>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-5" aria-busy>
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
      </div>
      <Skeleton className="h-[72px] w-full rounded-[var(--radius-card)]" />
      <Skeleton className="h-10 w-96" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-[var(--radius-card)]" />
        <Skeleton className="h-64 rounded-[var(--radius-card)]" />
      </div>
    </div>
  );
}

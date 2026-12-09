import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { Ban, CheckCircle2, Mail, MailCheck, MoreHorizontal, Pencil, RotateCcw, Trash2, UserPlus } from "lucide-react";
import { useCompanies, useDemand, useDemandEmailLogs } from "@/api/queries";
import { useRole } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DemandStatusPill, Pill } from "@/components/shared/Pills";
import { EmptyState, ErrorState } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { formatDate, formatDateTime } from "@/lib/format";
import { CountryCell, SeatsBar } from "../cells";
import { filledSeats, isExpiredActive, totalSeats } from "../model";
import { useDeleteDemand, useSendDemandEmail, useSetDemandStatus } from "../mutations";
import { AddApplicantsDialog } from "./AddApplicantsDialog";
import { ApplicantsTab } from "./ApplicantsTab";
import { DetailsTab } from "./DetailsTab";
import { PipelineBoard } from "./PipelineBoard";

/** Demand page (spec 6.8). One GET /demands/{id}; every tab reads that cache. */
export default function DemandPage() {
  const { demandId } = useParams();
  const q = useDemand(demandId);
  const role = useRole();
  const can = useCan();
  const url = useUrlState();
  const navigate = useNavigate();
  const companies = useCompanies();
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<"cancel" | "delete" | "email" | null>(null);
  const setStatus = useSetDemandStatus();
  const del = useDeleteDemand();
  const email = useSendDemandEmail();

  if (q.isLoading) return <PageSkeleton />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const d = q.data;
  const isCompany = role === "company";
  const company = companies.data?.find((c) => c.company_id === d.company_id)?.name;
  const active = d.status === "ACTIVE";
  const canAdd = can("demand.assignApplicants") && active;

  const tabs: { id: string; label: string; show: boolean; render: () => ReactNode }[] = [
    { id: "pipeline", label: "Pipeline", show: !isCompany, render: () => <PipelineBoard demand={d} onAddApplicants={canAdd ? () => setAdding(true) : undefined} /> },
    {
      id: "applicants",
      label: `${isCompany ? "Candidates" : "Applicants"} (${d.applicants.length})`,
      show: true,
      render: () => <ApplicantsTab demand={d} onAddApplicants={canAdd ? () => setAdding(true) : undefined} />,
    },
    { id: "details", label: "Details", show: true, render: () => <DetailsTab demand={d} /> },
    // F10: Email log is Admin only; for other roles it is neither rendered nor fetched.
    { id: "email", label: "Email log", show: can("demand.email.logs"), render: () => <EmailLogTab demandId={d.demand_id} /> },
  ];
  const visible = tabs.filter((t) => t.show);
  const tab = visible.find((t) => t.id === url.get("tab"))?.id ?? visible[0].id;

  const moreItems = [
    can("demand.edit") && (
      <DropdownMenuItem key="edit" onSelect={() => navigate(`/demands/${d.demand_id}/edit`)}>
        <Pencil /> Edit
      </DropdownMenuItem>
    ),
    can("demand.edit") && active && (
      <DropdownMenuItem key="complete" onSelect={() => setStatus.mutate({ demandId: d.demand_id, status: "COMPLETED", previous: d.status })}>
        <CheckCircle2 /> Mark completed
      </DropdownMenuItem>
    ),
    can("demand.edit") && !active && (
      <DropdownMenuItem key="reopen" onSelect={() => setStatus.mutate({ demandId: d.demand_id, status: "ACTIVE", previous: d.status })}>
        <RotateCcw /> Reopen
      </DropdownMenuItem>
    ),
    can("demand.cancel") && active && (
      <DropdownMenuItem key="cancel" destructive onSelect={() => setConfirm("cancel")}>
        <Ban /> Cancel demand
      </DropdownMenuItem>
    ),
    can("demand.delete") && (
      <DropdownMenuItem key="delete" destructive onSelect={() => setConfirm("delete")}>
        <Trash2 /> Delete
      </DropdownMenuItem>
    ),
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{d.title || "Untitled demand"}</h1>
            <DemandStatusPill status={d.status} />
            {isExpiredActive(d) && (
              <Pill tone="red" dot={false}>
                Expired
              </Pill>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {!isCompany && company && <span className="text-foreground">{company}</span>}
            <CountryCell value={d.country} />
            <span>Received {formatDate(d.received_date)}</span>
            <span className={isExpiredActive(d) ? "text-destructive" : undefined}>Expires {formatDate(d.expired_date)}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {can("demand.email.send") && (
            <Tooltip content={d.email ? `Sends the applicants CSV to ${d.email}` : "Add an email for CSV in Details first"}>
              <span>
                <Button onClick={() => setConfirm("email")} disabled={!d.email || email.isPending} loading={email.isPending}>
                  <Mail /> Send CSV email
                </Button>
              </span>
            </Tooltip>
          )}
          {moreItems.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-48">
                {moreItems.map((item, i) => {
                  const destructive = (item as React.ReactElement<{ destructive?: boolean }>).props.destructive;
                  const prevDestructive = i > 0 && (moreItems[i - 1] as React.ReactElement<{ destructive?: boolean }>).props.destructive;
                  return destructive && i > 0 && !prevDestructive ? [<DropdownMenuSeparator key={`sep-${i}`} />, item] : item;
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {can("demand.assignApplicants") && (
            <Tooltip content={active ? "Add applicants to this demand" : "Only active demands take new applicants"}>
              <span>
                <Button variant="primary" onClick={() => setAdding(true)} disabled={!active}>
                  <UserPlus /> Add applicants
                </Button>
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      <Card className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">Seats filled</p>
          <SeatsBar filled={filledSeats(d.applicants)} total={totalSeats(d)} />
        </div>
        <Stat label="On this demand" value={d.applicants.filter((a) => !a.cancelled).length} />
        <Stat label="Selected" value={filledSeats(d.applicants)} />
        <Stat label="Processing" value={d.applicants.filter((a) => a.selection === "PROCESSING").length} />
      </Card>

      <Tabs value={tab} onValueChange={(v) => url.set({ tab: v === visible[0].id ? null : v })}>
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

      {can("demand.assignApplicants") && <AddApplicantsDialog demand={d} open={adding} onOpenChange={setAdding} />}

      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Cancel this demand?"
        description="It is marked Cancelled and stops taking applicants. Applicants stay on it. You can undo right after."
        confirmLabel="Cancel demand"
        onConfirm={() => setStatus.mutateAsync({ demandId: d.demand_id, status: "CANCELLED", previous: d.status }).then(() => setConfirm(null))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this demand?"
        description={`${d.title || "This demand"}, its positions and its applicant links will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete demand"
        confirmText={d.title || undefined}
        onConfirm={() =>
          del.mutateAsync({ demandId: d.demand_id, title: d.title }).then(() => {
            setConfirm(null);
            navigate("/demands", { replace: true });
          })
        }
      />
      <ConfirmDialog
        open={confirm === "email"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Send the applicants CSV?"
        description={`A CSV of ${d.applicants.length} applicants goes to ${d.email}. The send is recorded in the Email log.`}
        confirmLabel="Send email"
        destructive={false}
        onConfirm={() => email.mutateAsync(d.demand_id).then(() => setConfirm(null))}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular text-lg font-semibold">{value}</p>
    </div>
  );
}

/** Email log (SRS 8.7). Mounted only for Admin and only when the tab is open. */
function EmailLogTab({ demandId }: { demandId: string }) {
  const q = useDemandEmailLogs(demandId, true);
  if (q.isLoading)
    return (
      <Card className="space-y-3 p-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </Card>
    );
  if (q.error) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} compact /></Card>;
  const logs = [...(q.data ?? [])].sort((a, b) => (b.email_sent_datetime ?? "").localeCompare(a.email_sent_datetime ?? ""));
  if (!logs.length) return <Card><EmptyState icon={<MailCheck />} title="No emails sent yet" description="Use Send CSV email to send the applicants list to the employer." /></Card>;
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="h-10 px-5 font-medium">Sent</th>
            <th className="h-10 px-3 font-medium">By</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((l, i) => (
            <tr key={`${l.email_sent_datetime}-${i}`} className="border-t">
              <td className="px-5 py-2.5 whitespace-nowrap">{formatDateTime(l.email_sent_datetime)}</td>
              <td className="px-3 py-2.5">{l.email_sent_by || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-5" aria-busy>
      <div className="space-y-2">
        <Skeleton className="h-7 w-80" />
        <Skeleton className="h-4 w-96" />
      </div>
      <Skeleton className="h-20 w-full rounded-[var(--radius-card)]" />
      <Skeleton className="h-10 w-80" />
      <div className="flex gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-72 w-64 rounded-[var(--radius-card)]" />
        ))}
      </div>
    </div>
  );
}


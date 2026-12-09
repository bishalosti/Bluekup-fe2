import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronDown, Download, RefreshCw, Users } from "lucide-react";
import { useDemandApplicantExtras } from "@/api/queries";
import type { ApplicantDemandStatus, DemandApplicantSummary, DemandDetail, PaymentStatus, SelectionStatus } from "@/api/types";
import { PAYMENT_STATUSES, SELECTION_STATUSES } from "@/api/types";
import { useRole } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/input";
import { Combobox } from "@/components/shared/Combobox";
import { DataTable } from "@/components/shared/DataTable";
import { Field } from "@/components/shared/Field";
import { FilterBar, type FilterDef } from "@/components/shared/FilterBar";
import { PaymentPill, Pill, SelectionPill, StagePill, ToneDot, TrcPill } from "@/components/shared/Pills";
import { EmptyState, NoResults } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { formatDate } from "@/lib/format";
import { PAYMENT_META, SELECTION_META, STAGES, STATUS_LABELS, stageOf, type StageId } from "@/lib/status";
import { downloadFile, toCsv } from "../../applicants/model";
import { useUpdateSelection } from "../../applicants/mutations";
import { useDemandPositionLabel } from "../model";
import { useBulkApplicationChange, type BulkChange } from "../mutations";

const STATUS_OPTIONS = STAGES.flatMap((stage) =>
  stage.statuses.map((s) => ({ value: s, label: STATUS_LABELS[s], hint: stage.label, keywords: [stage.label], icon: <ToneDot tone={stage.tone} /> })),
);

/**
 * Applicants tab (spec 6.8). Selection filter defaults to All, so Revoked stays visible.
 * Company sees a read-only list with the selection control only.
 */
export function ApplicantsTab({ demand, onAddApplicants }: { demand: DemandDetail; onAddApplicants?: () => void }) {
  const role = useRole();
  const can = useCan();
  const url = useUrlState();
  const navigate = useNavigate();
  const label = useDemandPositionLabel();
  const isCompany = role === "company";
  const extras = useDemandApplicantExtras(demand.demand_id, !isCompany);
  const bulk = useBulkApplicationChange(demand.demand_id);
  const [statusFor, setStatusFor] = useState<string[] | null>(null);
  const clearSel = useRef<(() => void) | null>(null);

  const positionOf = (a: DemandApplicantSummary) => {
    const p = demand.positions.find((x) => x.demand_position_id === a.demand_position_id);
    return p ? label(p) : "—";
  };

  const pos = url.getAll("pos");
  const sel = url.getAll("sel");
  const stages = url.getAll("stage") as StageId[];
  const q = (url.get("q") ?? "").toLowerCase();

  const rows = useMemo(
    () =>
      demand.applicants.filter(
        (a) =>
          (!pos.length || (a.demand_position_id && pos.includes(a.demand_position_id))) &&
          (!sel.length || sel.includes(a.selection ?? "NONE")) &&
          (!stages.length || stages.includes(stageOf(a.status)?.id ?? "intake")) &&
          (!q || (a.name ?? "").toLowerCase().includes(q) || (a.pp_number ?? "").toLowerCase().includes(q)),
      ),
    [demand.applicants, pos, sel, stages, q],
  );

  const filters: FilterDef[] = [
    ...(demand.positions.length > 1 ? [{ key: "pos", label: "Position", multi: true, options: demand.positions.map((p) => ({ value: p.demand_position_id, label: label(p) })) }] : []),
    ...(isCompany ? [] : [{ key: "stage", label: "Stage", multi: true, options: STAGES.map((s) => ({ value: s.id, label: s.label })) }]),
    { key: "sel", label: "Selection", multi: true, options: [...SELECTION_STATUSES.map((s) => ({ value: s, label: SELECTION_META[s].label })), { value: "NONE", label: "No selection" }] },
  ];

  const columns = useMemo<ColumnDef<DemandApplicantSummary, unknown>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        header: "Name",
        meta: { pinned: true },
        cell: ({ row: { original: a } }) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={a.name ?? undefined} className="size-7" />
            <span className="truncate font-medium">{a.name || "Unnamed"}</span>
            {a.cancelled && (
              <Pill tone="red" dot={false}>
                Cancelled
              </Pill>
            )}
          </div>
        ),
      },
      ...(isCompany ? [] : [{ id: "passport", accessorKey: "pp_number", header: "Passport no", cell: (c) => <span className="tabular">{(c.getValue() as string) || "—"}</span> } as ColumnDef<DemandApplicantSummary, unknown>]),
      { id: "position", accessorFn: (a) => positionOf(a), header: "Position" },
      ...(isCompany
        ? []
        : [
            {
              id: "stage",
              accessorFn: (a: DemandApplicantSummary) => stageOf(a.status)?.order ?? 0,
              header: "Stage",
              cell: ({ row: { original: a } }) => (
                <span title={a.status ? STATUS_LABELS[a.status] : undefined} className="flex flex-col items-start gap-0.5">
                  <StagePill status={a.status} />
                  <span className="text-[11px] text-muted-foreground">{a.status ? STATUS_LABELS[a.status] : ""}</span>
                </span>
              ),
            } as ColumnDef<DemandApplicantSummary, unknown>,
          ]),
      {
        id: "selection",
        accessorKey: "selection",
        header: "Selection",
        cell: ({ row: { original: a } }) => <SelectionMenu demandId={demand.demand_id} applicant={a} />,
      },
      ...(isCompany
        ? []
        : ([
            { id: "payment", accessorKey: "payment_status", header: "Payment", cell: (c) => <PaymentPill status={c.getValue() as string} /> },
            {
              id: "trc",
              header: "TRC",
              enableSorting: false,
              cell: ({ row: { original: a } }) => (extras.isLoading ? <span className="text-muted-foreground">…</span> : <TrcPill status={extras.data?.[a.applicant_id]?.trc_status} />),
            },
            {
              id: "next",
              header: "Next date",
              meta: { label: "Key next date" },
              accessorFn: (a: DemandApplicantSummary) => extras.data?.[a.applicant_id]?.next_date?.date ?? "",
              cell: ({ row: { original: a } }) => {
                const n = extras.data?.[a.applicant_id]?.next_date;
                if (extras.isLoading) return <span className="text-muted-foreground">…</span>;
                return n ? (
                  <span className="whitespace-nowrap">
                    {formatDate(n.date)} <span className="text-xs text-muted-foreground">{n.label}</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                );
              },
            },
          ] as ColumnDef<DemandApplicantSummary, unknown>[])),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isCompany, extras.data, extras.isLoading, demand.positions, demand.demand_id, label],
  );

  const exportRows = (list: DemandApplicantSummary[]) =>
    downloadFile(
      toCsv(
        list.map((a) => ({
          name: a.name ?? "",
          pp_number: a.pp_number ?? "",
          position: positionOf(a),
          stage: stageOf(a.status)?.label ?? "",
          status: a.status ? STATUS_LABELS[a.status] : "",
          selection: a.selection ? SELECTION_META[a.selection].label : "",
          payment: a.payment_status ? PAYMENT_META[a.payment_status].label : "",
          trc: extras.data?.[a.applicant_id]?.trc_status ?? "",
          next: extras.data?.[a.applicant_id]?.next_date ? `${extras.data[a.applicant_id].next_date!.label} ${formatDate(extras.data[a.applicant_id].next_date!.date)}` : "",
        })),
        [
          { key: "name", label: "Name" },
          { key: "pp_number", label: "Passport no" },
          { key: "position", label: "Position" },
          { key: "stage", label: "Stage" },
          { key: "status", label: "Status" },
          { key: "selection", label: "Selection" },
          { key: "payment", label: "Payment" },
          { key: "trc", label: "TRC" },
          { key: "next", label: "Next date" },
        ],
      ),
      `${(demand.title || "demand").replace(/[^\w-]+/g, "-").toLowerCase()}-applicants.csv`,
    );

  const apply = (ids: string[], change: BulkChange) => bulk.mutate({ ids, change }, { onSuccess: () => clearSel.current?.() });

  if (demand.applicants.length === 0) {
    return (
      <EmptyState icon={<Users />} title="No applicants on this demand yet" description={isCompany ? "Candidates appear here when the agency adds them." : "Add applicants to start the pipeline."}>
        {onAddApplicants && (
          <Button variant="primary" onClick={onAddApplicants}>
            Add applicants
          </Button>
        )}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <FilterBar searchPlaceholder={isCompany ? "Search name" : "Search name or passport"} filters={filters} resetKeys={["sort"]}>
        {!isCompany && (
          <Button size="sm" onClick={() => exportRows(rows)}>
            <Download /> Export CSV
          </Button>
        )}
      </FilterBar>

      <DataTable
        id={isCompany ? "demand-candidates" : "demand-applicants"}
        columns={columns}
        data={rows}
        getRowId={(a) => a.applicant_id}
        onRowClick={(a) => navigate(`/applicants/${a.applicant_id}`)}
        selectable={!isCompany}
        bulkActions={(selected, clear) => {
          clearSel.current = clear;
          const ids = selected.filter((a) => !a.cancelled).map((a) => a.applicant_id);
          return (
            <>
              {can("application.edit") && (
                <Button size="sm" disabled={!ids.length} onClick={() => setStatusFor(ids)}>
                  <RefreshCw /> Change status
                </Button>
              )}
              {can("application.selection") && (
                <BulkMenu
                  label="Selection"
                  disabled={!ids.length}
                  options={SELECTION_STATUSES.map((s) => ({ value: s, label: SELECTION_META[s].label }))}
                  onPick={(v) => apply(ids, { kind: "selection", value: v as SelectionStatus })}
                />
              )}
              {can("application.payment") && (
                <BulkMenu
                  label="Payment"
                  disabled={!ids.length}
                  options={PAYMENT_STATUSES.map((s) => ({ value: s, label: PAYMENT_META[s].label }))}
                  onPick={(v) => apply(ids, { kind: "payment", value: v as PaymentStatus })}
                />
              )}
              <Button size="sm" onClick={() => exportRows(selected)}>
                <Download /> Export
              </Button>
            </>
          );
        }}
        empty={<NoResults onClear={() => url.clear(["pos", "sel", "stage", "q"])} />}
      />

      {statusFor && (
        <BulkStatusDialog
          count={statusFor.length}
          onClose={() => setStatusFor(null)}
          onConfirm={(status, remarks) => {
            apply(statusFor, { kind: "status", value: status, remarks });
            setStatusFor(null);
          }}
        />
      )}
    </div>
  );
}

function BulkMenu({ label, options, onPick, disabled }: { label: string; options: { value: string; label: string }[]; onPick: (v: string) => void; disabled?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" disabled={disabled}>
          {label} <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-44">
        <DropdownMenuLabel>Set {label.toLowerCase()}</DropdownMenuLabel>
        {options.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => onPick(o.value)}>
            {o.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BulkStatusDialog({ count, onClose, onConfirm }: { count: number; onClose: () => void; onConfirm: (s: ApplicantDemandStatus, remarks: string) => void }) {
  const [status, setStatus] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change status for {count} {count === 1 ? "applicant" : "applicants"}</DialogTitle>
          <DialogDescription>Each change is saved to that applicant's timeline.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="New status" required>
            <Combobox value={status} onChange={setStatus} options={STATUS_OPTIONS} placeholder="Select status" searchPlaceholder="Search statuses or stages" />
          </Field>
          <Field label="Remarks" hint="Optional.">
            <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!status} onClick={() => status && onConfirm(status as ApplicantDemandStatus, remarks)}>
            Change status
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Selection in one click (Company included, SRS 7.10), optimistic with Undo. */
function SelectionMenu({ demandId, applicant: a }: { demandId: string; applicant: DemandApplicantSummary }) {
  const can = useCan();
  const update = useUpdateSelection();
  if (!can("application.selection") || a.cancelled) return <SelectionPill selection={a.selection} />;
  return (
    <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger
          className="inline-flex items-center gap-0.5 rounded-full transition-shadow hover:ring-2 hover:ring-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-label={`Change selection for ${a.name || "applicant"}`}
        >
          {a.selection ? <SelectionPill selection={a.selection} /> : <span className="text-sm text-muted-foreground">Set</span>}
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          <DropdownMenuRadioGroup
            value={a.selection ?? ""}
            onValueChange={(v) => update.mutate({ applicantId: a.applicant_id, demandId, selection: v as SelectionStatus, previous: a.selection ?? null })}
          >
            {SELECTION_STATUSES.map((s) => (
              <DropdownMenuRadioItem key={s} value={s}>
                {SELECTION_META[s].label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

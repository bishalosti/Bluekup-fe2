import { useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Search, X } from "lucide-react";
import { isApiError } from "@/api/client";
import * as ep from "@/api/endpoints";
import { keys, staleTimes } from "@/api/keys";
import type { ApplicantDetail, DemandDetail } from "@/api/types";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/shared/Combobox";
import { useDebounced } from "@/hooks/useDebounced";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { expiryState, nationalityLabel } from "../../applicants/model";
import { useAddToDemand } from "../../applicants/mutations";
import { positionSummary, useDemandPositionLabel } from "../model";

interface Picked {
  id: string;
  name: string;
  pp?: string | null;
}

/**
 * Add applicants to this demand (spec 6.8). Search by name or passport, pick several, choose a position for each.
 * Sends PATCH /demands/{id} with `applicants` only, the call Super Agency is allowed (SRS 8.4), always with demand_position_id (F3).
 */
export function AddApplicantsDialog({ demand, open, onOpenChange }: { demand: DemandDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [term, setTerm] = useState("");
  const search = useDebounced(term.trim(), 250);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [positions, setPositions] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const label = useDemandPositionLabel();
  const add = useAddToDemand();
  const single = demand.positions.length === 1 ? demand.positions[0].demand_position_id : null;

  const results = useQuery({
    queryKey: ["add-applicants", search],
    queryFn: () => ep.applicants.list({ search: search || undefined, limit: 20 }),
    enabled: open,
    staleTime: staleTimes.applicants,
  });

  const onDemand = useMemo(() => new Set(demand.applicants.map((a) => a.applicant_id)), [demand.applicants]);

  // Details of picked applicants only, for warnings (shared cache with the profile).
  const details = useQueries({
    queries: picked.map((p) => ({ queryKey: keys.applicant(p.id), queryFn: () => ep.applicants.get(p.id), staleTime: staleTimes.applicant })),
  });
  const detailOf = (id: string) => details.find((d) => (d.data as ApplicantDetail | undefined)?.applicant_id === id)?.data as ApplicantDetail | undefined;

  const warningsFor = (id: string) => {
    const d = detailOf(id);
    if (!d) return { block: null as string | null, warn: [] as string[] };
    const warn: string[] = [];
    let block: string | null = null;
    const s = expiryState(d.personal.pp_expiration_date, 0);
    if (s === "expired") block = `Passport expired on ${formatDate(d.personal.pp_expiration_date)}. The API refuses expired passports.`;
    else if (s === "unknown") block = "Passport expiry date is missing.";
    const active = d.demands.find((x) => x.demand_id !== demand.demand_id && (x.selection === "PROCESSING" || x.selection === "SELECTED"));
    if (active) warn.push(`Already ${active.selection === "SELECTED" ? "Selected" : "Processing"} on ${active.demand_title || "another demand"}.`);
    if (d.personal.cancelled) block = "This applicant is cancelled.";
    return { block, warn };
  };

  const toggle = (p: Picked) => {
    setError(null);
    setPicked((list) => (list.some((x) => x.id === p.id) ? list.filter((x) => x.id !== p.id) : [...list, p]));
  };

  const reset = () => {
    setTerm("");
    setPicked([]);
    setPositions({});
    setError(null);
  };

  const missingPosition = picked.filter((p) => !(positions[p.id] ?? single));
  const blocked = picked.filter((p) => warningsFor(p.id).block);
  const checking = details.some((d) => d.isLoading);

  const submit = () => {
    if (!picked.length || missingPosition.length || blocked.length) return;
    add.mutate(
      { demandId: demand.demand_id, demandTitle: demand.title, items: picked.map((p) => ({ applicant_id: p.id, demand_position_id: (positions[p.id] ?? single)! })) },
      {
        onSuccess: () => {
          reset();
          onOpenChange(false);
        },
        onError: (e) => setError(isApiError(e) ? e.message : "Could not add the applicants."),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="flex max-h-[90dvh] max-w-3xl flex-col">
        <DialogHeader>
          <DialogTitle>Add applicants to {demand.title || "this demand"}</DialogTitle>
          <DialogDescription>Search by name or passport number and pick one or more.</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2">
          {/* Search and results */}
          <div className="flex min-h-0 flex-col gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Name or passport no" className="pl-9" aria-label="Search applicants" />
            </div>
            <div className="min-h-48 flex-1 overflow-y-auto rounded-[var(--radius-control)] border md:max-h-[50dvh]">
              {results.isLoading ? (
                <div className="space-y-2 p-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : results.error ? (
                <p className="p-4 text-sm text-destructive">Could not search. Try again.</p>
              ) : !results.data?.items.length ? (
                <p className="p-4 text-center text-sm text-muted-foreground">No applicants found.</p>
              ) : (
                <ul role="listbox" aria-multiselectable aria-label="Applicants">
                  {results.data.items.map((a) => {
                    const already = onDemand.has(a.applicant_id);
                    const checked = picked.some((p) => p.id === a.applicant_id);
                    return (
                      <li key={a.applicant_id} role="option" aria-selected={checked} aria-disabled={already}>
                        <label className={cn("flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-accent/60", already && "cursor-not-allowed opacity-60 hover:bg-transparent")}>
                          <Checkbox
                            checked={checked || already}
                            disabled={already || a.cancelled}
                            onCheckedChange={() => toggle({ id: a.applicant_id, name: a.name || "Unnamed", pp: a.pp_number })}
                          />
                          <Avatar name={a.name ?? undefined} className="size-7" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{a.name || "Unnamed"}</span>
                            <span className="tabular block truncate text-xs text-muted-foreground">
                              {a.pp_number} · {nationalityLabel(a.nationality)}
                            </span>
                          </span>
                          {already && <span className="text-xs text-muted-foreground">On this demand</span>}
                          {a.cancelled && !already && <span className="text-xs text-destructive">Cancelled</span>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Picked, with position per applicant */}
          <div className="flex min-h-0 flex-col gap-2">
            <p className="text-sm font-medium">
              Selected <span className="tabular text-muted-foreground">({picked.length})</span>
            </p>
            <div className="min-h-48 flex-1 space-y-2 overflow-y-auto md:max-h-[50dvh]">
              {picked.length === 0 ? (
                <p className="rounded-[var(--radius-control)] border border-dashed p-6 text-center text-sm text-muted-foreground">Pick applicants on the left.</p>
              ) : (
                picked.map((p) => {
                  const w = warningsFor(p.id);
                  return (
                    <div key={p.id} className={cn("space-y-2 rounded-[var(--radius-control)] border p-3", w.block && "border-destructive/40")}>
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{p.name}</span>
                          <span className="tabular block text-xs text-muted-foreground">{p.pp}</span>
                        </span>
                        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${p.name}`} onClick={() => toggle(p)}>
                          <X />
                        </Button>
                      </div>
                      {demand.positions.length > 1 ? (
                        <Combobox
                          value={positions[p.id] ?? null}
                          onChange={(v) => setPositions((m) => ({ ...m, [p.id]: v ?? "" }))}
                          placeholder="Choose position"
                          aria-invalid={!positions[p.id]}
                          options={demand.positions.map((x) => ({ value: x.demand_position_id, label: positionSummary(x, label(x)) }))}
                        />
                      ) : demand.positions.length === 1 ? (
                        <p className="text-xs text-muted-foreground">Position: {label(demand.positions[0])}</p>
                      ) : null}
                      {w.block && (
                        <p className="flex gap-1.5 text-xs text-destructive">
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {w.block}
                        </p>
                      )}
                      {w.warn.map((x) => (
                        <p key={x} className="flex gap-1.5 text-xs text-status-amber-fg">
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {x}
                        </p>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {demand.positions.length === 0 && (
          <p className="rounded-[var(--radius-control)] bg-status-amber-bg px-3 py-2 text-sm text-status-amber-fg">This demand has no positions yet. An admin must add one first.</p>
        )}
        {error && (
          <p role="alert" className="rounded-[var(--radius-control)] bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
            {error}
          </p>
        )}

        <DialogFooter className="items-center">
          <span className="mr-auto text-xs text-muted-foreground">
            {blocked.length
              ? `Remove ${blocked.length} that cannot be added.`
              : missingPosition.length && picked.length
                ? `Choose a position for ${missingPosition.length}.`
                : checking
                  ? "Checking passports…"
                  : ""}
          </span>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            loading={add.isPending}
            disabled={!picked.length || missingPosition.length > 0 || blocked.length > 0 || demand.positions.length === 0}
            onClick={submit}
          >
            Add {picked.length || ""} {picked.length === 1 ? "applicant" : "applicants"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

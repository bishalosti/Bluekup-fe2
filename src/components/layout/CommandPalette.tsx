import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Briefcase, CornerDownLeft, Loader2, Plus, UserRound } from "lucide-react";
import * as ep from "@/api/endpoints";
import { can } from "@/auth/permissions";
import { useRole } from "@/auth/session";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { DemandStatusPill } from "@/components/shared/Pills";
import { useDebounced } from "@/hooks/useDebounced";
import { NATIONALITY_LABELS } from "@/lib/status";
import { NAV_ITEMS, navLabel } from "@/routes/nav";
import { display } from "@/lib/format";

/**
 * Global search (spec 7): applicants by passport or name, demands by title, and jump to pages.
 * Remote search runs only for roles that may call the endpoint.
 */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const role = useRole();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim(), 200);
  const remote = open && term.length >= 2;

  // Company is excluded from applicant search until the API scopes it to own demands (spec B1).
  const canApplicants = can(role, "applicant.search");
  const canDemands = can(role, "demand.view");

  const applicants = useQuery({
    queryKey: ["palette", "applicants", term],
    queryFn: () => ep.applicants.list({ search: term, limit: 6 }),
    enabled: remote && canApplicants,
    staleTime: 30_000,
  });
  const demands = useQuery({
    queryKey: ["palette", "demands", term],
    queryFn: () => ep.demands.list({ search: term, limit: 5 }),
    enabled: remote && canDemands,
    staleTime: 30_000,
  });

  const pages = useMemo(() => (role ? NAV_ITEMS.filter((i) => can(role, i.action)) : []), [role]);
  const creates = useMemo(
    () =>
      [
        { label: "New applicant", to: "/applicants/new", ok: can(role, "applicant.create") },
        { label: "New demand", to: "/demands/new", ok: can(role, "demand.create") },
        { label: "New tenant", to: "/tenants/new", ok: can(role, "tenant.create") },
      ].filter((c) => c.ok),
    [role],
  );

  const q = search.trim().toLowerCase();
  const pageMatches = pages.filter((p) => !q || navLabel(p, role!).toLowerCase().includes(q));
  const createMatches = creates.filter((c) => !q || c.label.toLowerCase().includes(q));

  const go = (to: string) => {
    onOpenChange(false);
    setSearch("");
    navigate(to);
  };

  const loading = (applicants.isFetching || demands.isFetching) && remote;
  const applicantItems = remote ? (applicants.data?.items ?? []) : [];
  const demandItems = remote ? (demands.data?.items ?? []) : [];
  const nothing = !loading && !pageMatches.length && !createMatches.length && !applicantItems.length && !demandItems.length;

  if (!role) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setSearch("");
      }}
    >
      <DialogContent hideClose className="top-[12vh] max-w-xl translate-y-0 gap-0 overflow-hidden p-0" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Search</DialogTitle>
        <Command shouldFilter={false} loop>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder={canApplicants ? "Search passport number, name or demand" : canDemands ? "Search demands or pages" : "Go to a page"}
          />
          <CommandList className="max-h-[min(420px,60vh)]">
            {loading && (
              <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" /> Searching
              </div>
            )}
            {nothing && <CommandEmpty>No results for “{search}”</CommandEmpty>}

            {applicantItems.length > 0 && (
              <CommandGroup heading="Applicants">
                {applicantItems.map((a) => (
                  <CommandItem key={a.applicant_id} value={`a-${a.applicant_id}`} onSelect={() => go(`/applicants/${a.applicant_id}`)}>
                    <UserRound />
                    <span className="truncate font-medium">{display(a.name)}</span>
                    <span className="tabular truncate text-xs text-muted-foreground">{display(a.pp_number)}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {a.nationality ? NATIONALITY_LABELS[a.nationality]?.flag : ""} {display(a.agency_name)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {demandItems.length > 0 && (
              <CommandGroup heading="Demands">
                {demandItems.map((d) => (
                  <CommandItem key={d.demand_id} value={`d-${d.demand_id}`} onSelect={() => go(`/demands/${d.demand_id}`)}>
                    <Briefcase />
                    <span className="truncate font-medium">{display(d.title)}</span>
                    <span className="truncate text-xs text-muted-foreground">{display(d.country)}</span>
                    <DemandStatusPill status={d.status} className="ml-auto" />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {createMatches.length > 0 && (
              <CommandGroup heading="Create">
                {createMatches.map((c) => (
                  <CommandItem key={c.to} value={`c-${c.to}`} onSelect={() => go(c.to)}>
                    <Plus /> {c.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {pageMatches.length > 0 && (
              <CommandGroup heading="Go to">
                {pageMatches.map((p) => (
                  <CommandItem key={p.to} value={`p-${p.to}`} onSelect={() => go(p.to)}>
                    <p.icon /> {navLabel(p, role)}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
          <div className="flex items-center gap-3 border-t px-3 py-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> to move
            </span>
            <span className="flex items-center gap-1">
              <Kbd>
                <CornerDownLeft className="size-3" />
              </Kbd>
              to open
            </span>
            <span className="flex items-center gap-1">
              <Kbd>Esc</Kbd> to close
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

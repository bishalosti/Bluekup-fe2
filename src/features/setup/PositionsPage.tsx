import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { Check, Pencil, Plus, Tags, Trash2, X } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { isApiError } from "@/api/client";
import { keys } from "@/api/keys";
import { usePositions } from "@/api/queries";
import type { Position, PositionListResponse } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState, ErrorState, NoResults } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { matchesSearch, plural } from "./orgs";

/**
 * Positions (spec 6.13): a flat catalogue with inline rename, add and delete, plus how many demands use each.
 * Delete is blocked while a position is in use. Super Agency sees the list read-only.
 */
export default function PositionsPage() {
  const can = useCan();
  const manage = can("position.manage");
  const url = useUrlState();
  const q = url.get("q");
  const positions = usePositions();
  const qc = useQueryClient();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Position | null>(null);
  const [draft, setDraft] = useState("");
  const addRef = useRef<HTMLInputElement>(null);

  const usage = useMemo(() => new Map((positions.data?.demands_per_position ?? []).map((d) => [d.position_id, d.count])), [positions.data]);
  const all = useMemo(
    () => [...(positions.data?.positions ?? [])].sort((a, b) => a.label.localeCompare(b.label)),
    [positions.data],
  );
  const rows = all.filter((p) => matchesSearch(q, p.label));
  const invalidate = () => qc.invalidateQueries({ queryKey: keys.positions() });
  const exists = (label: string, exceptId?: string) => all.some((p) => p.id !== exceptId && p.label.toLowerCase() === label.trim().toLowerCase());

  const add = useMutation({
    meta: { silentError: true },
    mutationFn: (labels: string[]) => ep.positions.create(labels),
    onSuccess: (res: PositionListResponse, labels) => {
      qc.setQueryData(keys.positions(), res);
      setDraft("");
      toast.success(labels.length === 1 ? `${labels[0]} added` : `${labels.length} positions added`);
      addRef.current?.focus();
    },
    onError: (e) => toast.error(isApiError(e) ? e.message : "Could not add the position. Try again."),
  });

  const rename = useMutation({
    meta: { silentError: true },
    mutationFn: ({ id, label }: { id: string; label: string }) => ep.positions.rename(id, label),
    onMutate: async ({ id, label }) => {
      await qc.cancelQueries({ queryKey: keys.positions() });
      const prev = qc.getQueryData<PositionListResponse>(keys.positions());
      if (prev) qc.setQueryData(keys.positions(), { ...prev, positions: prev.positions.map((p) => (p.id === id ? { ...p, label } : p)) });
      setRenaming(null);
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.positions(), ctx.prev);
      toast.error(isApiError(e) ? e.message : "Could not rename. Try again.");
    },
    onSettled: () => void invalidate(),
  });

  const remove = useMutation({
    mutationFn: (p: Position) => ep.positions.remove(p.id),
    onSuccess: (_r, p) => {
      void invalidate();
      toast.success(`${p.label} deleted`);
    },
  });

  const submitAdd = (e: FormEvent) => {
    e.preventDefault();
    // Several at once: "Driver, Cook, Cleaner".
    const labels = [...new Set(draft.split(",").map((s) => s.trim()).filter(Boolean))];
    if (!labels.length) return;
    const fresh = labels.filter((l) => !exists(l));
    if (!fresh.length) return toast.info(labels.length === 1 ? `${labels[0]} already exists` : "Those positions already exist");
    add.mutate(fresh);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Positions" description={manage ? "Job titles used on demands." : "Job titles used on demands. View only."} />

      {manage && (
        <Card className="p-4">
          <form onSubmit={submitAdd} className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label htmlFor="new-position" className="sr-only">
              New position
            </label>
            <Input
              id="new-position"
              ref={addRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Add positions, e.g. Driver, Cook, Cleaner"
              autoComplete="off"
              className="sm:flex-1"
            />
            <Button type="submit" variant="primary" loading={add.isPending} disabled={!draft.trim()}>
              <Plus /> Add
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Separate several with commas.</p>
        </Card>
      )}

      <FilterBar searchPlaceholder="Search positions" />

      <Card className="overflow-hidden">
        {positions.isLoading ? (
          <ul aria-busy="true" aria-label="Loading positions">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="flex items-center justify-between border-b px-4 py-3 last:border-0">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-16" />
              </li>
            ))}
          </ul>
        ) : positions.error ? (
          <ErrorState error={positions.error} onRetry={() => positions.refetch()} compact />
        ) : !rows.length ? (
          q ? (
            <NoResults onClear={() => url.clear(["q"])} compact />
          ) : (
            <EmptyState
              compact
              icon={<Tags />}
              title="No positions yet"
              description={manage ? "Add the job titles your demands ask for." : "Positions added by your admin appear here."}
            />
          )
        ) : (
          <ul aria-label="Positions">
            {rows.map((p) => {
              const count = usage.get(p.id) ?? 0;
              return (
                <li key={p.id} className="group flex min-h-12 items-center gap-3 border-b px-4 py-1.5 last:border-0 hover:bg-muted/40">
                  {renaming === p.id ? (
                    <RenameRow
                      position={p}
                      exists={(l) => exists(l, p.id)}
                      onCancel={() => setRenaming(null)}
                      onSave={(label) => (label === p.label ? setRenaming(null) : rename.mutate({ id: p.id, label }))}
                    />
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.label}</span>
                      {count ? (
                        <Link to={`/demands?position=${encodeURIComponent(p.id)}`} className="tabular text-sm text-muted-foreground hover:text-foreground hover:underline">
                          {plural(count, "demand")}
                        </Link>
                      ) : (
                        <span className="text-sm text-muted-foreground">Not used</span>
                      )}
                      {manage && (
                        <div className="flex items-center gap-0.5">
                          <Button variant="ghost" size="icon-sm" aria-label={`Rename ${p.label}`} onClick={() => setRenaming(p.id)}>
                            <Pencil />
                          </Button>
                          {count ? (
                            <Tooltip content={`Used by ${plural(count, "demand")}. Remove it from those demands first.`}>
                              {/* aria-disabled keeps it focusable so the reason is reachable by keyboard */}
                              <Button variant="ghost" size="icon-sm" aria-disabled aria-label={`Cannot delete ${p.label}: used by ${plural(count, "demand")}`} className="opacity-40">
                                <Trash2 />
                              </Button>
                            </Tooltip>
                          ) : (
                            <Button variant="destructive-ghost" size="icon-sm" aria-label={`Delete ${p.label}`} onClick={() => setDeleting(p)}>
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!positions.isLoading && !positions.error && rows.length > 0 && (
          <p className="border-t px-4 py-2.5 text-sm text-muted-foreground">{plural(rows.length, "position")}</p>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.label ?? "position"}?`}
        description="It is no longer offered when creating demands."
        onConfirm={() => deleting && remove.mutateAsync(deleting)}
      />
    </div>
  );
}

function RenameRow({ position, exists, onSave, onCancel }: { position: Position; exists: (label: string) => boolean; onSave: (label: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(position.label);
  const trimmed = value.trim();
  const error = !trimmed ? "Enter a name" : exists(trimmed) ? "A position with this name exists" : null;
  const save = () => !error && onSave(trimmed);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      save();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  };
  return (
    <div className="flex flex-1 items-center gap-2">
      <div className="min-w-0 flex-1">
        <Input
          autoFocus
          aria-label={`New name for ${position.label}`}
          aria-invalid={error ? true : undefined}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKey}
          onFocus={(e) => e.currentTarget.select()}
          className="h-8"
        />
        {error && value !== position.label && <p className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
      <Button variant="ghost" size="icon-sm" aria-label="Save name" onClick={save} disabled={Boolean(error)}>
        <Check />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Cancel rename" onClick={onCancel}>
        <X />
      </Button>
    </div>
  );
}

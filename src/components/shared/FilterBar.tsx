import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Bookmark, Check, ChevronDown, Plus, Search, Trash2, X } from "lucide-react";
import { useUrlState } from "@/hooks/useUrlState";
import { useDebounced } from "@/hooks/useDebounced";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface FilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

export type FilterDef =
  | {
      type?: "select";
      key: string;
      label: string;
      options: FilterOption[];
      /** Allow several values (repeated URL params). */
      multi?: boolean;
      loading?: boolean;
      searchable?: boolean;
    }
  | {
      type: "toggle";
      key: string;
      label: string;
    };

/**
 * Filter bar synced to the URL (spec 7): search, dropdown filters, active chips, clear all, saved views.
 * Pages read the same URL keys with `useUrlState()` to build their queries.
 */
export function FilterBar({
  searchKey = "q",
  searchPlaceholder = "Search",
  filters = [],
  savedViewsId,
  resetKeys = [],
  children,
  className,
}: {
  searchKey?: string | null;
  searchPlaceholder?: string;
  filters?: FilterDef[];
  /** Enables saved views for this list, stored on this device. */
  savedViewsId?: string;
  /** Extra URL keys cleared by "Clear all" (e.g. sort). */
  resetKeys?: string[];
  /** Right-side extras: view toggle, column chooser. */
  children?: ReactNode;
  className?: string;
}) {
  const url = useUrlState();
  const urlSearch = searchKey ? (url.get(searchKey) ?? "") : "";
  const [text, setText] = useState(urlSearch);
  const debounced = useDebounced(text, 250);

  useEffect(() => {
    if (searchKey && debounced !== urlSearch) url.set({ [searchKey]: debounced.trim() || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  // External URL changes (saved view, clear all, back button) update the box.
  useEffect(() => {
    if (urlSearch !== debounced) setText(urlSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch]);

  const chips = useMemo(() => {
    const out: { key: string; value?: string; label: string }[] = [];
    for (const f of filters) {
      if (f.type === "toggle") {
        if (url.getBool(f.key)) out.push({ key: f.key, label: f.label });
        continue;
      }
      for (const v of url.getAll(f.key)) {
        const opt = f.options.find((o) => o.value === v);
        out.push({ key: f.key, value: v, label: `${f.label}: ${opt?.label ?? (f.loading ? "…" : v)}` });
      }
    }
    return out;
  }, [filters, url]);

  const allKeys = [...(searchKey ? [searchKey] : []), ...filters.map((f) => f.key), ...resetKeys];
  const hasActive = chips.length > 0 || Boolean(urlSearch);

  const removeChip = (c: { key: string; value?: string }) => {
    if (c.value === undefined) return url.set({ [c.key]: null });
    url.set({ [c.key]: url.getAll(c.key).filter((v) => v !== c.value) });
  };

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {searchKey && (
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              className={cn(inputClass, "pl-9")}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}

        {filters.map((f) =>
          f.type === "toggle" ? (
            <ToggleFilter key={f.key} label={f.label} active={url.getBool(f.key)} onChange={(on) => url.set({ [f.key]: on })} />
          ) : (
            <SelectFilter
              key={f.key}
              def={f}
              values={url.getAll(f.key)}
              onChange={(values) => url.set({ [f.key]: f.multi ? values : (values[0] ?? null) })}
            />
          ),
        )}

        {savedViewsId && <SavedViews id={savedViewsId} keys={allKeys} />}

        {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
      </div>

      {hasActive && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => (
            <span
              key={`${c.key}:${c.value ?? ""}`}
              className="inline-flex h-7 items-center gap-1 rounded-full border bg-card pr-1 pl-2.5 text-xs font-medium"
            >
              {c.label}
              <button
                type="button"
                aria-label={`Remove filter ${c.label}`}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                onClick={() => removeChip(c)}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-muted-foreground"
            onClick={() => {
              setText("");
              url.clear(allKeys);
            }}
          >
            Clear all
          </Button>
        </div>
      )}
    </div>
  );
}

function ToggleFilter({ label, active, onChange }: { label: string; active: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onChange(!active)}
      className={cn(
        "inline-flex h-control items-center gap-1.5 rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150",
        active ? "border-primary/40 bg-primary-soft text-primary-soft-foreground" : "border-input bg-card hover:bg-accent",
      )}
    >
      {active && <Check className="size-3.5" />}
      {label}
    </button>
  );
}

function SelectFilter({
  def,
  values,
  onChange,
}: {
  def: Extract<FilterDef, { options: FilterOption[] }>;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const count = values.length;
  const single = !def.multi && count === 1 ? def.options.find((o) => o.value === values[0])?.label : undefined;
  const searchable = def.searchable ?? def.options.length > 7;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-control items-center gap-1.5 rounded-[var(--radius-control)] border px-3 text-sm font-medium transition-colors duration-150",
            count ? "border-primary/40 bg-primary-soft text-primary-soft-foreground" : "border-input bg-card hover:bg-accent",
          )}
        >
          {single ?? def.label}
          {def.multi && count > 0 && (
            <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] text-primary-foreground">
              {count}
            </span>
          )}
          <ChevronDown className="size-3.5 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64">
        <Command>
          {searchable && <CommandInput placeholder={`Search ${def.label.toLowerCase()}`} />}
          <CommandList>
            <CommandEmpty>{def.loading ? "Loading…" : "No options"}</CommandEmpty>
            <CommandGroup>
              {def.options.map((o) => {
                const on = values.includes(o.value);
                return (
                  <CommandItem
                    key={o.value}
                    value={o.value}
                    keywords={[o.label]}
                    onSelect={() => {
                      if (def.multi) onChange(on ? values.filter((v) => v !== o.value) : [...values, o.value]);
                      else {
                        onChange(on ? [] : [o.value]);
                        setOpen(false);
                      }
                    }}
                  >
                    {def.multi ? (
                      <span
                        className={cn(
                          "grid size-4 place-items-center rounded-[4px] border",
                          on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                        )}
                      >
                        {on && <Check className="size-3 !text-primary-foreground" strokeWidth={3} />}
                      </span>
                    ) : null}
                    {o.icon}
                    <span className="truncate">{o.label}</span>
                    {!def.multi && <Check className={cn("ml-auto !text-primary", on ? "opacity-100" : "opacity-0")} />}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {count > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    onSelect={() => {
                      onChange([]);
                      setOpen(false);
                    }}
                    className="justify-center text-muted-foreground"
                  >
                    Clear
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/* ---------- Saved views (stored per device) ---------- */

interface SavedView {
  name: string;
  query: string;
}

const viewsKey = (id: string) => `bluekup.views.${id}`;
const readViews = (id: string): SavedView[] => {
  try {
    return JSON.parse(localStorage.getItem(viewsKey(id)) || "[]");
  } catch {
    return [];
  }
};

export function SavedViews({ id, keys }: { id: string; keys: string[] }) {
  const url = useUrlState();
  const [views, setViews] = useState<SavedView[]>(() => readViews(id));
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const current = useMemo(() => {
    const p = new URLSearchParams();
    for (const k of keys) url.getAll(k).forEach((v) => p.append(k, v));
    return p.toString();
  }, [url, keys]);

  const persist = (next: SavedView[]) => {
    setViews(next);
    localStorage.setItem(viewsKey(id), JSON.stringify(next));
  };

  const apply = (v: SavedView) => {
    const p = new URLSearchParams(v.query);
    const patch: Record<string, string[] | null> = Object.fromEntries(keys.map((k) => [k, null]));
    for (const k of new Set(p.keys())) patch[k] = p.getAll(k);
    url.set(patch);
  };

  return (
    <DropdownMenu
      onOpenChange={(o) => {
        if (!o) {
          setNaming(false);
          setName("");
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="text-muted-foreground">
          <Bookmark /> Views
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Saved views</DropdownMenuLabel>
        {views.length === 0 && <p className="px-2 pb-2 text-xs text-muted-foreground">Save the current filters to reuse them later.</p>}
        {views.map((v) => (
          <DropdownMenuItem key={v.name} onSelect={() => apply(v)} className="group">
            <Check className={cn(v.query === current ? "opacity-100 !text-primary" : "opacity-0")} />
            <span className="truncate">{v.name}</span>
            <button
              type="button"
              aria-label={`Delete view ${v.name}`}
              className="ml-auto rounded p-0.5 opacity-0 group-data-[highlighted]:opacity-100 hover:text-destructive"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                persist(views.filter((x) => x.name !== v.name));
              }}
            >
              <Trash2 className="size-3.5" />
            </button>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {naming ? (
          <form
            className="flex gap-1.5 p-1"
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim();
              if (!n) return;
              persist([...views.filter((x) => x.name !== n), { name: n, query: current }]);
              setNaming(false);
              setName("");
            }}
          >
            <Input autoFocus placeholder="View name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} className="h-8" />
            <Button type="submit" size="sm" variant="primary">
              Save
            </Button>
          </form>
        ) : (
          <DropdownMenuItem
            disabled={!current}
            onSelect={(e) => {
              e.preventDefault();
              setNaming(true);
            }}
          >
            <Plus /> Save current view
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

import { useState, type ReactNode } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { inputClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ComboOption {
  value: string;
  label: string;
  /** Extra text matched by search (e.g. dial code, ISO code). */
  keywords?: string[];
  icon?: ReactNode;
  hint?: ReactNode;
}

interface BaseProps {
  options: ComboOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  loading?: boolean;
  error?: boolean;
  className?: string;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
  /** Optional item rendered at the end of the list, e.g. "Create position". */
  footer?: (search: string, close: () => void) => ReactNode;
}

/** Searchable single select on cached reference data. */
export function Combobox({
  value,
  onChange,
  clearable,
  ...p
}: BaseProps & { value?: string | null; onChange: (value: string | null) => void; clearable?: boolean }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = p.options.find((o) => o.value === value);

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setSearch("");
      }}
    >
      <PopoverTrigger asChild disabled={p.disabled || p.loading}>
        <button
          type="button"
          id={p.id}
          role="combobox"
          aria-label={p["aria-label"]}
          aria-expanded={open}
          aria-invalid={p["aria-invalid"] || p.error || undefined}
          className={cn(inputClass, "items-center justify-between gap-2 text-left", p.className)}
        >
          {p.loading ? (
            <Skeleton className="h-4 w-24" />
          ) : selected ? (
            <span className="flex min-w-0 items-center gap-2">
              {selected.icon}
              <span className="truncate">{selected.label}</span>
            </span>
          ) : (
            <span className="truncate text-muted-foreground">{p.placeholder ?? "Select"}</span>
          )}
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            {clearable && selected && !p.disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear"
                className="rounded p-0.5 hover:bg-accent hover:text-foreground"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange(null);
                }}
              >
                <X className="size-3.5" />
              </span>
            )}
            <ChevronsUpDown className="size-4" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-60">
        <Command>
          <CommandInput placeholder={p.searchPlaceholder ?? "Search"} value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>{p.emptyText ?? "No matches"}</CommandEmpty>
            <CommandGroup>
              {p.options.map((o) => (
                <CommandItem
                  key={o.value}
                  value={o.value}
                  keywords={[o.label, ...(o.keywords ?? [])]}
                  onSelect={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                >
                  {o.icon}
                  <span className="truncate">{o.label}</span>
                  {o.hint && <span className="ml-auto pl-2 text-xs text-muted-foreground">{o.hint}</span>}
                  <Check className={cn("ml-auto !text-primary", o.value === value ? "opacity-100" : "opacity-0", o.hint && "ml-2")} />
                </CommandItem>
              ))}
            </CommandGroup>
            {p.footer?.(search, () => setOpen(false))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const MAX_CHIPS = 3;

/** Searchable multi select (e.g. agencies on a demand, spec 6.7). */
export function MultiCombobox({
  value,
  onChange,
  ...p
}: BaseProps & { value: string[]; onChange: (value: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const selected = p.options.filter((o) => value.includes(o.value));
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={p.disabled || p.loading}>
        <button
          type="button"
          id={p.id}
          role="combobox"
          aria-expanded={open}
          aria-invalid={p["aria-invalid"] || p.error || undefined}
          className={cn(
            inputClass.replace("h-control", ""),
            "h-auto min-h-[var(--control-height)] gap-2 py-[5px] pr-2 text-left",
            selected.length ? "pl-1.5" : "pl-3",
            p.className,
          )}
        >
          {p.loading ? (
            <Skeleton className="h-4 w-24" />
          ) : selected.length ? (
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              {selected.slice(0, MAX_CHIPS).map((o) => (
                <span
                  key={o.value}
                  title={o.label}
                  className="inline-flex h-6 max-w-full min-w-0 items-center gap-1 rounded-md border border-border/60 bg-muted/70 pr-1 pl-2 text-xs font-medium"
                >
                  <span className="truncate whitespace-nowrap">{o.label}</span>
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={`Remove ${o.label}`}
                    className="grid size-4 shrink-0 place-items-center rounded-sm text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggle(o.value);
                    }}
                  >
                    <X className="size-3" />
                  </span>
                </span>
              ))}
              {selected.length > MAX_CHIPS && (
                <span
                  className="inline-flex h-6 shrink-0 items-center rounded-md bg-primary-soft px-2 text-xs font-medium text-primary-soft-foreground"
                  title={selected.slice(MAX_CHIPS).map((o) => o.label).join(", ")}
                >
                  +{selected.length - MAX_CHIPS} more
                </span>
              )}
            </span>
          ) : (
            <span className="flex-1 truncate text-muted-foreground">{p.placeholder ?? "Select"}</span>
          )}
          <span className="flex shrink-0 items-center gap-0.5 self-center">
            {selected.length > 0 && !p.disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear all"
                className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange([]);
                }}
              >
                <X className="size-3.5" />
              </span>
            )}
            <ChevronsUpDown className="size-4 text-muted-foreground" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-60">
        <Command>
          <CommandInput placeholder={p.searchPlaceholder ?? "Search"} />
          <CommandList>
            <CommandEmpty>{p.emptyText ?? "No matches"}</CommandEmpty>
            <CommandGroup>
              {p.options.map((o) => {
                const on = value.includes(o.value);
                return (
                  <CommandItem key={o.value} value={o.value} keywords={[o.label, ...(o.keywords ?? [])]} onSelect={() => toggle(o.value)}>
                    <span
                      className={cn(
                        "grid size-4 place-items-center rounded-[4px] border",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                      )}
                    >
                      {on && <Check className="size-3 !text-primary-foreground" strokeWidth={3} />}
                    </span>
                    {o.icon}
                    <span className="truncate">{o.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

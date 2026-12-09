import { useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useAgencies, useCompanies, useNationalities, usePositions } from "@/api/queries";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useCan } from "@/auth/useCan";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { countries, currencies, findCountry } from "@/lib/countries";
import { NATIONALITY_LABELS } from "@/lib/status";
import { humanize } from "@/lib/utils";
import { Combobox, MultiCombobox, type ComboOption } from "./Combobox";

/**
 * Searchable selects on cached reference data (spec 7). No free-text IDs anywhere (spec 10 #12).
 * Each select shows a skeleton while loading and does not call endpoints the role cannot use.
 */

interface SelectProps {
  value?: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  id?: string;
  className?: string;
  "aria-invalid"?: boolean;
}

const flagIcon = (flag: string) => <span className="text-base leading-none">{flag}</span>;

/** Country picker. Stores the English country name by default (the API stores free text). */
export function CountrySelect({ valueMode = "name", value, onChange, ...p }: SelectProps & { valueMode?: "name" | "code" }) {
  const options = useMemo<ComboOption[]>(
    () =>
      countries().map((c) => ({
        value: valueMode === "code" ? c.code : c.name,
        label: c.name,
        keywords: [c.code],
        icon: flagIcon(c.flag),
      })),
    [valueMode],
  );
  // Tolerate existing values saved as code or differently cased names.
  const match = findCountry(value);
  const normalised = match ? (valueMode === "code" ? match.code : match.name) : value;
  return <Combobox {...p} value={normalised} onChange={onChange} options={options} placeholder={p.placeholder ?? "Select country"} searchPlaceholder="Search countries" />;
}

export function CurrencySelect(p: SelectProps) {
  const options = useMemo<ComboOption[]>(
    () => currencies().map((c) => ({ value: c.code, label: c.code, hint: c.name, keywords: [c.name] })),
    [],
  );
  return <Combobox {...p} options={options} placeholder={p.placeholder ?? "Currency"} searchPlaceholder="Search currencies" />;
}

/** Nationality from GET /nationalities with readable labels ("Nepali"), never free text (spec 6.4). */
export function NationalitySelect(p: SelectProps) {
  const { data, isLoading } = useNationalities();
  const options = useMemo<ComboOption[]>(
    () =>
      (data ?? Object.keys(NATIONALITY_LABELS)).map((n) => {
        const meta = NATIONALITY_LABELS[n];
        return { value: n, label: meta?.label ?? humanize(n), icon: meta ? flagIcon(meta.flag) : undefined };
      }),
    [data],
  );
  return <Combobox {...p} options={options} loading={isLoading} placeholder={p.placeholder ?? "Select nationality"} searchPlaceholder="Search" />;
}

/** Position from GET /positions. Admin can create a new position inline (spec 6.7). */
export function PositionSelect({ allowCreate, ...p }: SelectProps & { allowCreate?: boolean }) {
  const { data, isLoading } = usePositions();
  const can = useCan();
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (label: string) => ep.positions.create([label]),
    onSuccess: (res, label) => {
      qc.setQueryData(keys.positions(), res);
      const created = res.positions.find((x) => x.label.toLowerCase() === label.toLowerCase());
      if (created) p.onChange(created.id);
    },
  });
  const options = useMemo<ComboOption[]>(() => (data?.positions ?? []).map((x) => ({ value: x.id, label: x.label })), [data]);
  const canCreate = allowCreate && can("position.manage");

  return (
    <Combobox
      {...p}
      options={options}
      loading={isLoading}
      placeholder={p.placeholder ?? "Select position"}
      searchPlaceholder="Search positions"
      emptyText={canCreate ? "No matches. Create it below." : "No matches"}
      footer={
        canCreate
          ? (search, close) => {
              const label = search.trim();
              if (!label || options.some((o) => o.label.toLowerCase() === label.toLowerCase())) return null;
              return (
                <CommandGroup forceMount>
                  <CommandItem
                    forceMount
                    value={`__create__${label}`}
                    disabled={create.isPending}
                    onSelect={() => create.mutate(label, { onSuccess: close })}
                  >
                    <Plus /> Create “{label}”
                  </CommandItem>
                </CommandGroup>
              );
            }
          : undefined
      }
    />
  );
}

export function AgencySelect(p: SelectProps) {
  const { data, isLoading } = useAgencies();
  const options = useMemo<ComboOption[]>(
    () => (data ?? []).map((a) => ({ value: a.agency_id, label: a.name || "Unnamed agency", hint: a.country ?? undefined })),
    [data],
  );
  return <Combobox {...p} options={options} loading={isLoading} placeholder={p.placeholder ?? "Select agency"} searchPlaceholder="Search agencies" />;
}

export function AgencyMultiSelect(p: Omit<SelectProps, "value" | "onChange"> & { value: string[]; onChange: (v: string[]) => void }) {
  const { data, isLoading } = useAgencies();
  const options = useMemo<ComboOption[]>(() => (data ?? []).map((a) => ({ value: a.agency_id, label: a.name || "Unnamed agency" })), [data]);
  return <MultiCombobox {...p} options={options} loading={isLoading} placeholder={p.placeholder ?? "Select agencies"} searchPlaceholder="Search agencies" />;
}

export function CompanySelect(p: SelectProps) {
  const { data, isLoading } = useCompanies();
  const options = useMemo<ComboOption[]>(
    () => (data ?? []).map((c) => ({ value: c.company_id, label: c.name || "Unnamed company", hint: c.country ?? undefined })),
    [data],
  );
  return <Combobox {...p} options={options} loading={isLoading} placeholder={p.placeholder ?? "Select company"} searchPlaceholder="Search companies" />;
}

/** Plain enum select (statuses, gender, etc.) with the same look. */
export function EnumSelect<V extends string>({
  options,
  ...p
}: SelectProps & { options: { value: V; label: string }[] }) {
  return <Combobox {...p} options={options} />;
}

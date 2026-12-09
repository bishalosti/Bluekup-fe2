import { useEffect, useMemo, useState } from "react";
import { AsYouType, isValidPhoneNumber, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { ChevronDown } from "lucide-react";
import { useOwnManpower } from "@/api/queries";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { inputClass } from "@/components/ui/input";
import { countries, defaultPhoneCountry } from "@/lib/countries";
import { cn } from "@/lib/utils";

/** E.164 check for Zod schemas: `z.string().refine(isE164Phone)`. */
export const isE164Phone = (v?: string | null) => !v || isValidPhoneNumber(v);

/** "+9779812345678" shown as "+977 981-2345678". Unparseable values are shown as stored. */
export const formatPhone = (v?: string | null) => (v ? (parsePhoneNumberFromString(v)?.formatInternational() ?? v) : "");

/**
 * Phone input that outputs E.164 (+9779812345678).
 * Country defaults to the tenant's country, falling back to Nepal (+977), never +1 (spec 6.4, 10 #2).
 */
export function PhoneInput({
  value,
  onChange,
  defaultCountry,
  id,
  disabled,
  placeholder,
  className,
  "aria-invalid": invalid,
  onBlur,
}: {
  value?: string | null;
  onChange: (e164: string) => void;
  defaultCountry?: CountryCode;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  "aria-invalid"?: boolean;
  onBlur?: () => void;
}) {
  const tenant = useOwnManpower();
  const fallback = defaultCountry ?? defaultPhoneCountry(tenant.data?.country);
  const parsed = useMemo(() => (value ? parsePhoneNumberFromString(value) : undefined), [value]);

  const [country, setCountry] = useState<CountryCode>(parsed?.country ?? fallback);
  const [national, setNational] = useState(() => (parsed ? parsed.formatNational() : ""));
  const [open, setOpen] = useState(false);

  // Follow tenant country once it loads, while the field is still empty.
  useEffect(() => {
    if (!value && !national) setCountry(fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallback]);

  // Sync when the value changes from outside (form reset, OCR prefill).
  useEffect(() => {
    const current = toE164(national, country);
    if ((value ?? "") === current) return;
    const p = value ? parsePhoneNumberFromString(value) : undefined;
    if (p?.country) setCountry(p.country);
    setNational(p ? p.formatNational() : value ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const list = countries();
  const selected = list.find((c) => c.code === country);

  const emit = (nat: string, c: CountryCode) => onChange(toE164(nat, c));

  return (
    <div className={cn("flex", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild disabled={disabled}>
          <button
            type="button"
            aria-label={`Country code ${selected?.dial ?? ""}`}
            className={cn(inputClass, "w-auto shrink-0 gap-1.5 rounded-r-none border-r-0 pr-2 pl-3 hover:bg-accent/60")}
          >
            <span className="text-[17px] leading-none">{selected?.flag}</span>
            <span className="tabular text-sm leading-none">{selected?.dial}</span>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72">
          <Command>
            <CommandInput placeholder="Search country or code" />
            <CommandList>
              <CommandEmpty>No matches</CommandEmpty>
              <CommandGroup>
                {list.map((c) => (
                  <CommandItem
                    key={c.code}
                    value={c.code}
                    keywords={[c.name, c.dial]}
                    onSelect={() => {
                      setCountry(c.code);
                      setOpen(false);
                      emit(national, c.code);
                    }}
                  >
                    <span className="text-base leading-none">{c.flag}</span>
                    <span className="truncate">{c.name}</span>
                    <span className="ml-auto tabular text-xs text-muted-foreground">{c.dial}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        placeholder={placeholder ?? (country === "NP" ? "98XXXXXXXX" : "Phone number")}
        className={cn(inputClass, "rounded-l-none tabular")}
        value={national}
        onBlur={() => {
          const p = parsePhoneNumberFromString(national, country);
          if (p?.isValid()) setNational(p.formatNational());
          onBlur?.();
        }}
        onChange={(e) => {
          const raw = e.target.value;
          // A pasted international number switches the country.
          if (raw.trim().startsWith("+")) {
            const p = parsePhoneNumberFromString(raw);
            if (p?.country) {
              setCountry(p.country);
              setNational(new AsYouType(p.country).input(p.nationalNumber));
              onChange(p.number);
              return;
            }
          }
          setNational(raw);
          emit(raw, country);
        }}
      />
    </div>
  );
}

function toE164(national: string, country: CountryCode) {
  const digits = national.replace(/[^\d]/g, "");
  if (!digits) return "";
  const p = parsePhoneNumberFromString(national, country);
  return p ? p.number : `+${digits}`;
}

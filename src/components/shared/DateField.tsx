import { useEffect, useState } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { format, isValid, parse } from "date-fns";
import { CalendarDays } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { inputClass } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatDate, parseDate, toApiDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const TYPED_FORMATS = ["d MMM yyyy", "d MMMM yyyy", "dd/MM/yyyy", "d/M/yyyy", "dd-MM-yyyy", "yyyy-MM-dd", "d.M.yyyy"];

function parseTyped(text: string): Date | null {
  const t = text.trim();
  if (!t) return null;
  for (const f of TYPED_FORMATS) {
    const d = parse(t, f, new Date());
    if (isValid(d) && d.getFullYear() > 1900) return d;
  }
  return null;
}

/**
 * Date field: shows "12 Jan 2026", stores "YYYY-MM-DD" (spec 7).
 * Accepts typing (12 Jan 2026, 12/01/2026, 2026-01-12) or picking from a calendar.
 */
export function DateField({
  value,
  onChange,
  id,
  disabled,
  placeholder = "DD MMM YYYY",
  fromYear = 1940,
  toYear = new Date().getFullYear() + 15,
  minDate,
  maxDate,
  className,
  "aria-invalid": invalid,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
  onBlur,
}: {
  value?: string | null;
  onChange: (value: string | null) => void;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  fromYear?: number;
  toYear?: number;
  minDate?: Date;
  maxDate?: Date;
  className?: string;
  "aria-invalid"?: boolean;
  /** For a date input without its own <label>, e.g. the two halves of a range. */
  "aria-label"?: string;
  "aria-describedby"?: string;
  onBlur?: () => void;
}) {
  const selected = parseDate(value) ?? undefined;
  const [text, setText] = useState(selected ? formatDate(selected) : "");
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState<Date | undefined>(selected);

  useEffect(() => {
    setText(selected ? formatDate(selected) : "");
    if (selected) setMonth(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commitText = () => {
    if (!text.trim()) {
      if (value) onChange(null);
      return;
    }
    const d = parseTyped(text);
    if (d) {
      onChange(toApiDate(d));
      setText(format(d, "d MMM yyyy"));
    } else {
      // Keep what they typed so they can fix it; restore on next value change.
      setText(selected ? formatDate(selected) : text);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className={cn("relative", className)}>
          <input
            id={id}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-label={ariaLabel}
            aria-describedby={describedBy}
            placeholder={placeholder}
            className={cn(inputClass, "pr-10 tabular")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              commitText();
              onBlur?.();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitText();
              }
              if (e.key === "ArrowDown" && e.altKey) setOpen(true);
            }}
          />
          <PopoverTrigger asChild disabled={disabled}>
            <button
              type="button"
              aria-label="Open calendar"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <CalendarDays className="size-4" />
            </button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent align="end" className="w-auto p-2">
        <DayPicker
          mode="single"
          selected={selected}
          month={month}
          onMonthChange={setMonth}
          onSelect={(d) => {
            onChange(d ? toApiDate(d) : null);
            setOpen(false);
          }}
          captionLayout="dropdown"
          startMonth={new Date(fromYear, 0)}
          endMonth={new Date(toYear, 11)}
          disabled={[...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : [])]}
          weekStartsOn={0}
          className="silk-rdp"
        />
        {value && (
          <div className="flex justify-end border-t px-1 pt-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              Clear
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

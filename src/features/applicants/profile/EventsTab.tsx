import { useMemo, useState } from "react";
import { differenceInCalendarDays, isToday } from "date-fns";
import { CalendarPlus, CalendarDays } from "lucide-react";
import { isApiError } from "@/api/client";
import type { ApplicantDetail, DemandApplicationFields, EventType } from "@/api/types";
import { EVENT_TYPES } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/shared/Combobox";
import { DateField } from "@/components/shared/DateField";
import { Field } from "@/components/shared/Field";
import { EventTypePill } from "@/components/shared/Pills";
import { EmptyState } from "@/components/shared/States";
import { formatDate, parseDate } from "@/lib/format";
import { EVENT_TYPE_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useUpdateApplication } from "../mutations";

/** Event type to the demand application date it is projected from (SRS 11.1). */
const DATE_FIELD: Record<EventType, keyof DemandApplicationFields> = {
  FLIGHT: "flight_date",
  INTERVIEW: "interview_date",
  APPOINTMENT: "appointment_date",
  PCC_RECEIVED: "pcc_received_date",
  PCC_APOSTILLE: "pcc_apostille_date",
};

/**
 * Events for this applicant (spec 6.5). GET /events cannot filter by applicant, so events are derived
 * from the cached demand application dates: no extra call. Adding an event sets that date.
 */
export function EventsTab({ applicant }: { applicant: ApplicantDetail }) {
  const can = useCan();
  const [dialog, setDialog] = useState<{ demandId?: string; type?: EventType; date?: string | null } | null>(null);
  const canEdit = can("application.edit") && !applicant.personal.cancelled;

  const events = useMemo(
    () =>
      applicant.demands
        .flatMap((d) =>
          EVENT_TYPES.map((t) => ({ type: t, date: d[DATE_FIELD[t]] as string | null | undefined, demand: d }))
            .filter((e) => parseDate(e.date)),
        )
        .sort((a, b) => parseDate(b.date)!.getTime() - parseDate(a.date)!.getTime()),
    [applicant.demands],
  );

  const now = Date.now();
  const upcoming = events.filter((e) => parseDate(e.date)!.getTime() >= now - 86_400_000).reverse();
  const past = events.filter((e) => parseDate(e.date)!.getTime() < now - 86_400_000);

  return (
    <div className="space-y-4">
      {canEdit && applicant.demands.length > 0 && (
        <div className="flex justify-end">
          <Button onClick={() => setDialog({})}>
            <CalendarPlus /> Add event
          </Button>
        </div>
      )}
      {events.length === 0 ? (
        <Card>
          <EmptyState icon={<CalendarDays />} title="No events" description={applicant.demands.length ? "Interview, appointment, PCC and flight dates appear here." : "Events appear once the applicant is on a demand."} />
        </Card>
      ) : (
        <>
          {[
            ["Upcoming", upcoming],
            ["Past", past],
          ].map(([label, list]) =>
            (list as typeof events).length ? (
              <Card key={label as string}>
                <h3 className="border-b px-5 py-3 text-sm font-semibold">{label as string}</h3>
                <ul className="divide-y">
                  {(list as typeof events).map((e) => {
                    const d = parseDate(e.date)!;
                    return (
                      <li key={`${e.demand.demand_id}-${e.type}`}>
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setDialog({ demandId: e.demand.demand_id, type: e.type, date: e.date })}
                          className="flex w-full items-center gap-4 px-5 py-3 text-left transition-colors enabled:hover:bg-accent/60"
                        >
                          <div className={cn("w-24 shrink-0 text-sm", isToday(d) && "font-semibold text-primary")}>
                            {formatDate(d)}
                            <p className="text-xs font-normal text-muted-foreground">{isToday(d) ? "Today" : relativeDays(d)}</p>
                          </div>
                          <EventTypePill type={e.type} />
                          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                            {e.demand.demand_title || "Demand"}
                            {e.type === "FLIGHT" && e.demand.flight_number ? ` · ${e.demand.flight_number}` : ""}
                            {e.type === "APPOINTMENT" && e.demand.appointment_title ? ` · ${e.demand.appointment_title}` : ""}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ) : null,
          )}
        </>
      )}
      {dialog && <EventDialog applicant={applicant} initial={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}

function EventDialog({
  applicant,
  initial,
  onClose,
}: {
  applicant: ApplicantDetail;
  initial: { demandId?: string; type?: EventType; date?: string | null };
  onClose: () => void;
}) {
  const update = useUpdateApplication(applicant.applicant_id);
  const editing = Boolean(initial.type);
  const [demandId, setDemandId] = useState<string | null>(initial.demandId ?? applicant.demands[0]?.demand_id ?? null);
  const [type, setType] = useState<EventType | null>(initial.type ?? null);
  const [date, setDate] = useState<string | null>(initial.date ?? null);
  const [extra, setExtra] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (!demandId || !type || !date) return;
    const fields: Partial<DemandApplicationFields> = { [DATE_FIELD[type]]: date };
    if (extra.trim() && type === "FLIGHT") fields.flight_number = extra.trim();
    if (extra.trim() && type === "APPOINTMENT") fields.appointment_title = extra.trim();
    update.mutate({ demandId, fields }, { onSuccess: onClose, onError: (e) => setError(isApiError(e) ? e.message : "Could not save.") });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Change event date" : "Add event"}</DialogTitle>
          <DialogDescription>Saves the matching date on the demand application. It then shows in the calendar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {applicant.demands.length > 1 && (
            <Field label="Demand" required>
              <Combobox value={demandId} onChange={setDemandId} disabled={editing} options={applicant.demands.map((d) => ({ value: d.demand_id, label: d.demand_title || "Demand" }))} />
            </Field>
          )}
          <Field label="Type" required>
            <Combobox value={type} onChange={(v) => setType(v as EventType | null)} disabled={editing} options={EVENT_TYPES.map((t) => ({ value: t, label: EVENT_TYPE_META[t].label }))} placeholder="Select type" />
          </Field>
          <Field label="Date" required>
            <DateField value={date} onChange={setDate} />
          </Field>
          {(type === "FLIGHT" || type === "APPOINTMENT") && (
            <Field label={type === "FLIGHT" ? "Flight no" : "Appointment title"}>
              <Input value={extra} onChange={(e) => setExtra(e.target.value)} />
            </Field>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!demandId || !type || !date} loading={update.isPending} onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function relativeDays(d: Date) {
  const n = differenceInCalendarDays(d, new Date());
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

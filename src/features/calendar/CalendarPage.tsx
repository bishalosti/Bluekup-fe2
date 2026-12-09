import { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCompanies, useEventsList, useEventsRange, useEveryDemand } from "@/api/queries";
import { EVENT_TYPES, type CalendarEvent, type EventListParams, type EventType } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
import { Combobox } from "@/components/shared/Combobox";
import { InfiniteListFooter } from "@/components/shared/InfiniteListFooter";
import { PageHeader } from "@/components/shared/PageHeader";
import { CompanySelect, EnumSelect } from "@/components/shared/Selects";
import { ErrorState } from "@/components/shared/States";
import { ApplicantQuickView } from "@/features/applicants/ApplicantQuickView";
import { useUrlState } from "@/hooks/useUrlState";
import { display, formatDate, parseDate, toApiDate } from "@/lib/format";
import { EVENT_TYPE_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { EventIcon, EventRow, eventKey, eventToneClass, useEventLabels } from "./events";

type View = "agenda" | "week" | "month";
const AGENDA_DAYS = 30;
const WEEK = { weekStartsOn: 0 as const }; // Sunday first, the working week in Nepal and the Gulf.

/** Calendar (spec 6.10): Agenda (default), Week and Month. Filters live in the URL; no raw ID inputs. */
export default function CalendarPage() {
  const url = useUrlState();
  const view = (["agenda", "week", "month"].includes(url.get("view") ?? "") ? url.get("view") : "agenda") as View;
  const anchor = parseDate(url.get("date")) ?? new Date();
  const type = (EVENT_TYPES as readonly string[]).includes(url.get("type") ?? "") ? (url.get("type") as EventType) : undefined;
  const companyId = url.get("company");
  const demandId = url.get("demand");
  const [open, setOpen] = useState<CalendarEvent | null>(null);
  const labels = useEventLabels();

  const range = useMemo(() => {
    if (view === "week") return { from: startOfWeek(anchor, WEEK), to: endOfWeek(anchor, WEEK) };
    if (view === "month") return { from: startOfWeek(startOfMonth(anchor), WEEK), to: endOfWeek(endOfMonth(anchor), WEEK) };
    return { from: anchor, to: addDays(anchor, AGENDA_DAYS - 1) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, toApiDate(anchor)]);

  const filters: Omit<EventListParams, "cursor" | "limit"> = {
    from_date: toApiDate(range.from),
    to_date: toApiDate(range.to),
    event_type: type,
    company_id: companyId,
    demand_id: demandId,
  };

  const step = (dir: 1 | -1) => {
    const next = view === "week" ? addWeeks(anchor, dir) : view === "month" ? addMonths(anchor, dir) : addDays(anchor, dir * AGENDA_DAYS);
    url.set({ date: toApiDate(next) });
  };

  const title =
    view === "month"
      ? format(anchor, "MMMM yyyy")
      : `${formatDate(range.from)} to ${formatDate(range.to)}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Calendar"
        description="Flights, interviews, appointments and PCC dates from demand applications."
      />

      <Filters type={type} companyId={companyId} demandId={demandId} />

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={view} onValueChange={(v) => url.set({ view: v === "agenda" ? null : v })}>
          <TabsList aria-label="Calendar view">
            <TabsTrigger value="agenda">Agenda</TabsTrigger>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Previous" onClick={() => step(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Next" onClick={() => step(1)}>
            <ChevronRight />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => url.set({ date: null })}>
            Today
          </Button>
        </div>
        <h2 className="text-[15px] font-semibold" aria-live="polite">
          {title}
        </h2>
      </div>

      {view === "agenda" ? (
        <AgendaView filters={filters} labels={labels} onOpen={setOpen} />
      ) : (
        <GridView view={view} filters={filters} range={range} anchor={anchor} labels={labels} onOpen={setOpen} onDay={(d) => url.set({ view: null, date: d })} />
      )}

      <ApplicantQuickView applicantId={open?.applicant_id ?? null} demandId={open?.demand_id} onClose={() => setOpen(null)} />
    </div>
  );
}

/* ---------- Filters ---------- */

function Filters({ type, companyId, demandId }: { type?: EventType; companyId?: string; demandId?: string }) {
  const url = useUrlState();
  const demands = useEveryDemand();
  const companies = useCompanies();
  const demandOptions = useMemo(
    () =>
      (demands.data ?? [])
        .filter((d) => !companyId || d.company_id === companyId)
        .map((d) => ({
          value: d.demand_id,
          label: d.title || "Untitled demand",
          hint: companies.data?.find((c) => c.company_id === d.company_id)?.name ?? undefined,
        })),
    [demands.data, companies.data, companyId],
  );
  const active = Boolean(type || companyId || demandId);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <EnumSelect
        value={type ?? null}
        onChange={(v) => url.set({ type: v })}
        options={EVENT_TYPES.map((t) => ({ value: t, label: EVENT_TYPE_META[t].label }))}
        placeholder="All event types"
        clearable
        className="w-full sm:w-48"
      />
      <CompanySelect
        value={companyId ?? null}
        onChange={(v) => {
          const keep = v && demandId && demands.data?.find((d) => d.demand_id === demandId)?.company_id === v;
          url.set({ company: v, demand: keep ? demandId : null });
        }}
        placeholder="All companies"
        clearable
        className="w-full sm:w-56"
      />
      <Combobox
        value={demandId ?? null}
        onChange={(v) => {
          const d = demands.data?.find((x) => x.demand_id === v);
          url.set({ demand: v, ...(d?.company_id ? { company: d.company_id } : {}) });
        }}
        options={demandOptions}
        loading={demands.isLoading}
        placeholder="All demands"
        searchPlaceholder="Search demands"
        emptyText="No demands"
        clearable
        className="w-full sm:w-64"
      />
      {active && (
        <Button variant="ghost" size="sm" onClick={() => url.clear(["type", "company", "demand"])}>
          Clear filters
        </Button>
      )}
    </div>
  );
}

/* ---------- Agenda ---------- */

function dayHeading(d: string) {
  const date = parseDate(d)!;
  return `${isToday(date) ? "Today · " : ""}${format(date, "EEEE")} ${formatDate(date)}`;
}

function AgendaView({
  filters,
  labels,
  onOpen,
}: {
  filters: Omit<EventListParams, "cursor" | "limit">;
  labels: ReturnType<typeof useEventLabels>;
  onOpen: (e: CalendarEvent) => void;
}) {
  const q = useEventsList({ ...filters, limit: 50 });
  const days = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of q.items) map.set(e.event_date, [...(map.get(e.event_date) ?? []), e]);
    return [...map];
  }, [q.items]);

  if (q.isLoading)
    return (
      <Card className="space-y-3 p-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-8 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3 w-64" />
            </div>
          </div>
        ))}
      </Card>
    );
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.items.length === 0)
    return (
      <Card className="px-5 py-14 text-center">
        <p className="font-medium">Nothing scheduled</p>
        <p className="mt-1 text-sm text-muted-foreground">No events match these filters in the next {AGENDA_DAYS} days.</p>
      </Card>
    );

  return (
    <Card className={cn("overflow-hidden", q.isPlaceholderData && "opacity-60")}>
      {days.map(([d, events]) => (
        <section key={d} aria-label={dayHeading(d)} className="border-b last:border-b-0">
          <h3 className={cn("flex items-center justify-between bg-muted/40 px-5 py-2 text-xs font-semibold", isToday(parseDate(d)!) ? "text-primary" : "text-muted-foreground")}>
            <span>{dayHeading(d)}</span>
            <span className="tabular font-normal">{events.length}</span>
          </h3>
          <div className="p-1.5">
            {events.map((e, i) => (
              <EventRow key={eventKey(e, i)} event={e} labels={labels} onOpen={onOpen} />
            ))}
          </div>
        </section>
      ))}
      <InfiniteListFooter
        count={q.items.length}
        noun="events"
        hasNextPage={q.hasNextPage}
        isFetchingNextPage={q.isFetchingNextPage}
        fetchNextPage={q.fetchNextPage}
        className="border-t"
      />
    </Card>
  );
}

/* ---------- Week and Month ---------- */

const MAX_IN_CELL = { week: 8, month: 3 };

function GridView({
  view,
  filters,
  range,
  anchor,
  labels,
  onOpen,
  onDay,
}: {
  view: "week" | "month";
  filters: Omit<EventListParams, "cursor" | "limit">;
  range: { from: Date; to: Date };
  anchor: Date;
  labels: ReturnType<typeof useEventLabels>;
  onOpen: (e: CalendarEvent) => void;
  onDay: (date: string) => void;
}) {
  const q = useEventsRange(filters);
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of q.data ?? []) map.set(e.event_date, [...(map.get(e.event_date) ?? []), e]);
    return map;
  }, [q.data]);
  const days = eachDayOfInterval({ start: range.from, end: range.to });
  const max = MAX_IN_CELL[view];

  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  return (
    <Card className={cn("overflow-hidden", q.isPlaceholderData && "opacity-60")}>
      <div className="relative overflow-x-auto">
        <div className={cn("grid grid-cols-7", view === "week" ? "min-w-[760px]" : "min-w-[700px]")}>
          {days.slice(0, 7).map((d) => (
            <div key={d.toISOString()} className="border-b bg-muted/40 px-2 py-2 text-xs font-medium text-muted-foreground">
              {format(d, "EEE")}
            </div>
          ))}
          {days.map((d) => {
            const key = toApiDate(d);
            const events = byDay.get(key) ?? [];
            const outside = view === "month" && !isSameMonth(d, anchor);
            return (
              <div
                key={key}
                className={cn(
                  "flex flex-col gap-1 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0",
                  view === "week" ? "min-h-64" : "min-h-28",
                  outside && "bg-muted/30",
                )}
              >
                <button
                  type="button"
                  onClick={() => onDay(key)}
                  aria-label={`${formatDate(d)}: ${events.length} events. Open in agenda`}
                  className={cn(
                    "tabular grid size-6 place-items-center self-start rounded-full text-xs hover:bg-accent",
                    isToday(d) ? "bg-primary font-semibold text-primary-foreground hover:bg-primary-hover" : outside ? "text-muted-foreground" : "text-foreground",
                  )}
                >
                  {format(d, "d")}
                </button>
                {q.isLoading ? (
                  <Skeleton className="h-5 w-full" />
                ) : (
                  <>
                    {events.slice(0, max).map((e, i) => (
                      <GridChip key={eventKey(e, i)} event={e} labels={labels} onOpen={onOpen} detailed={view === "week"} />
                    ))}
                    {events.length > max && (
                      <button type="button" onClick={() => onDay(key)} className="px-1 text-left text-xs text-primary hover:underline">
                        {events.length - max} more
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

function GridChip({
  event: e,
  labels,
  onOpen,
  detailed,
}: {
  event: CalendarEvent;
  labels: ReturnType<typeof useEventLabels>;
  onOpen: (e: CalendarEvent) => void;
  detailed: boolean;
}) {
  const typeLabel = EVENT_TYPE_META[e.event_type]?.label ?? e.event_type;
  const sub = [labels.demand(e.demand_id), labels.company(e), labels.position(e.position)].filter((x) => x !== "—").join(" · ");
  return (
    <Tooltip content={`${typeLabel}: ${display(e.name)}${sub ? ` · ${sub}` : ""}`}>
      <button
        type="button"
        onClick={() => onOpen(e)}
        className={cn("flex w-full min-w-0 items-start gap-1.5 rounded-md px-1.5 py-1 text-left text-xs transition-opacity hover:opacity-80", eventToneClass(e.event_type))}
      >
        <EventIcon type={e.event_type} className="mt-px size-4 bg-transparent [&_svg]:size-3" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {!detailed && <span className="sr-only">{typeLabel}: </span>}
            {display(e.name)}
          </span>
          {detailed && <span className="block truncate opacity-80">{typeLabel}</span>}
          {detailed && sub && <span className="block truncate opacity-80">{sub}</span>}
        </span>
      </button>
    </Tooltip>
  );
}

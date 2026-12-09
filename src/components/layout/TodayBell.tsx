import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Bell } from "lucide-react";
import { useEventsList } from "@/api/queries";
import type { CalendarEvent } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { ErrorState } from "@/components/shared/States";
import { toApiDate } from "@/lib/format";
import { EventRow, eventKey, useEventLabels } from "@/features/calendar/events";
import { formatNumber } from "@/lib/format";


/** "Today" bell (spec 2.3): events due today, from GET /events?date=today. Staff only. */
export function TodayBell() {
  const can = useCan();
  const allowed = can("page.calendar");
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const today = toApiDate(new Date());
  const q = useEventsList({ date: today, limit: 50 }, { enabled: allowed });

  if (!allowed) return null;
  const count = q.items.length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip content="Today">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="nav" aria-label={`Today: ${count} events`} className="relative">
            <Bell />
            {count > 0 && (
              <span className="tabular pointer-events-none absolute top-1 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground ring-2 ring-background">
                {count > 9 ? "9+" : count}
              </span>
            )}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="w-[min(380px,calc(100vw-1rem))]">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Today</p>
            <p className="text-xs text-muted-foreground">
              {q.isLoading ? "Loading" : q.error ? "Could not load" : `${formatNumber(count)}${q.hasNextPage ? "+" : ""} due today`}
            </p>
          </div>
          <Button variant="ghost" size="sm" asChild onClick={() => setOpen(false)}>
            <Link to="/calendar">Open calendar</Link>
          </Button>
        </div>
        <div className="max-h-96 overflow-y-auto p-1">
          {q.isLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </div>
            ))
          ) : q.error ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} compact />
          ) : count === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing due today.</div>
          ) : (
            <BellEvents
              items={q.items}
              onOpen={(ev) => {
                setOpen(false);
                navigate(`/applicants/${ev.applicant_id}`);
              }}
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Mounted only while the popover is open, so demand and company titles load on demand. */
function BellEvents({ items, onOpen }: { items: CalendarEvent[]; onOpen: (e: CalendarEvent) => void }) {
  const labels = useEventLabels();
  return (
    <>
      {items.map((e, i) => (
        <EventRow key={eventKey(e, i)} event={e} labels={labels} onOpen={onOpen} />
      ))}
    </>
  );
}

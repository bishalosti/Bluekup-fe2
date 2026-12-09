import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight, GripVertical, Users } from "lucide-react";
import type { ApplicantDemandStatus, DemandApplicantSummary, DemandDetail } from "@/api/types";
import { SELECTION_STATUSES } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Combobox } from "@/components/shared/Combobox";
import { Field } from "@/components/shared/Field";
import { FilterBar, type FilterDef } from "@/components/shared/FilterBar";
import { Pill, SelectionPill, StatusPill, ToneDot } from "@/components/shared/Pills";
import { EmptyState, NoResults } from "@/components/shared/States";
import { useUrlState } from "@/hooks/useUrlState";
import { useFitToViewport } from "@/hooks/useFitToViewport";
import { SELECTION_META, STAGES, STATUS_LABELS, stageOf, type Stage } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useUpdateStatus } from "../../applicants/mutations";
import { useDemandPositionLabel } from "../model";

interface Move {
  applicant: DemandApplicantSummary;
  stage: Stage;
}

/**
 * Pipeline tab (spec 6.8): one column per stage (2.4) plus Exceptions.
 * Drag a card to another column, or focus a card and press ← / → , then confirm with remarks.
 */
export function PipelineBoard({ demand, onAddApplicants }: { demand: DemandDetail; onAddApplicants?: () => void }) {
  const can = useCan();
  const url = useUrlState();
  const positionLabel = useDemandPositionLabel();
  const canMove = can("application.edit");
  const [move, setMove] = useState<Move | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const dragging = useRef<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const pos = url.getAll("pos");
  const sel = url.getAll("sel");
  const q = (url.get("q") ?? "").toLowerCase();

  const positionOf = (a: DemandApplicantSummary) => {
    const p = demand.positions.find((x) => x.demand_position_id === a.demand_position_id);
    return p ? positionLabel(p) : null;
  };

  const visible = useMemo(
    () =>
      demand.applicants.filter(
        (a) =>
          (!pos.length || (a.demand_position_id && pos.includes(a.demand_position_id))) &&
          (!sel.length || sel.includes(a.selection ?? "NONE")) &&
          (!q || (a.name ?? "").toLowerCase().includes(q) || (a.pp_number ?? "").toLowerCase().includes(q)),
      ),
    [demand.applicants, pos, sel, q],
  );

  const byStage = useMemo(() => {
    const m = new Map<string, DemandApplicantSummary[]>(STAGES.map((s) => [s.id, []]));
    for (const a of visible) m.get(stageOf(a.status)?.id ?? "intake")!.push(a);
    return m;
  }, [visible]);

  const showBoard = demand.applicants.length > 0 && visible.length > 0;
  const boardHeight = useFitToViewport(boardRef, { enabled: showBoard, bottomGap: 40, min: 360 });
  const edges = useScrollEdges(scroller, showBoard);
  const autoScroll = useDragAutoScroll(scroller);

  const filters: FilterDef[] = [
    ...(demand.positions.length > 1
      ? [{ key: "pos", label: "Position", multi: true, options: demand.positions.map((p) => ({ value: p.demand_position_id, label: positionLabel(p) })) }]
      : []),
    {
      key: "sel",
      label: "Selection",
      multi: true,
      options: [...SELECTION_STATUSES.map((s) => ({ value: s, label: SELECTION_META[s].label })), { value: "NONE", label: "No selection" }],
    },
  ];

  if (demand.applicants.length === 0) {
    return (
      <Card>
        <EmptyState icon={<Users />} title="No applicants on this demand yet" description="Add applicants to start the pipeline.">
          {onAddApplicants && (
            <Button variant="primary" onClick={onAddApplicants}>
              Add applicants
            </Button>
          )}
        </EmptyState>
      </Card>
    );
  }

  const keyMove = (a: DemandApplicantSummary, dir: -1 | 1) => {
    const i = STAGES.findIndex((s) => s.id === (stageOf(a.status)?.id ?? "intake"));
    const next = STAGES[i + dir];
    if (next) setMove({ applicant: a, stage: next });
  };

  return (
    <div className="flex flex-col gap-4">
      <FilterBar searchPlaceholder="Search name or passport" filters={filters} resetKeys={[]}>
        {canMove && <span className="hidden text-xs text-muted-foreground xl:inline">Drag a card, or focus it and press ← →</span>}
      </FilterBar>

      {visible.length === 0 ? (
        <Card>
          <NoResults onClear={() => url.clear(["pos", "sel", "q"])} />
        </Card>
      ) : (
        <div
          ref={boardRef}
          className="relative"
          style={{ height: boardHeight }}
          // While a card is dragged, keep the board and columns scrolling when the pointer nears an edge.
          onDragOverCapture={(e) => dragging.current && autoScroll.track(e.clientX, e.clientY)}
          onDropCapture={autoScroll.stop}
        >
          {/* Edge fades and arrows show there are more stages to the side. */}
          <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-background to-transparent transition-opacity duration-200", edges.left ? "opacity-100" : "opacity-0")} />
          <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-background to-transparent transition-opacity duration-200", edges.right ? "opacity-100" : "opacity-0")} />
          <ScrollArrow side="left" show={edges.left} onClick={() => edges.scrollBy(-1)} />
          <ScrollArrow side="right" show={edges.right} onClick={() => edges.scrollBy(1)} />
          <div
            ref={scroller}
            className="h-full snap-x snap-proximity overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-smooth pb-3"
            role="list"
            aria-label="Pipeline stages"
          >
          <div className="flex h-full w-max gap-3">
            {STAGES.map((stage) => {
              const cards = byStage.get(stage.id) ?? [];
              return (
                <section
                  key={stage.id}
                  role="listitem"
                  aria-label={`${stage.label}, ${cards.length} applicants`}
                  onDragOver={(e) => {
                    if (!canMove || !dragging.current) return;
                    e.preventDefault();
                    setDragOver(stage.id);
                  }}
                  onDragLeave={() => setDragOver((s) => (s === stage.id ? null : s))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(null);
                    const a = demand.applicants.find((x) => x.applicant_id === dragging.current);
                    dragging.current = null;
                    if (a && stageOf(a.status)?.id !== stage.id) setMove({ applicant: a, stage });
                  }}
                  className={cn(
                    "flex h-full min-h-0 w-[17rem] shrink-0 snap-start flex-col rounded-[var(--radius-card)] border border-border/70 bg-muted/50 transition-colors duration-150 dark:bg-white/[0.02]",
                    stage.id === "exceptions" && "bg-status-red-bg/40",
                    dragOver === stage.id && "border-primary bg-primary/5",
                  )}
                >
                  <header className="flex h-11 shrink-0 items-center gap-2 px-3.5">
                    <ToneDot tone={stage.tone} />
                    <h3 className="min-w-0 truncate text-sm font-medium" title={stage.label}>{stage.label}</h3>
                    <span className="tabular ml-auto grid h-5 min-w-5 place-items-center rounded-full border bg-card px-1.5 text-[11px] font-medium text-muted-foreground">{cards.length}</span>
                  </header>
                  <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain px-2.5 pb-2.5">
                    {cards.map((a) => (
                      <li key={a.applicant_id}>
                        <BoardCard
                          applicant={a}
                          position={positionOf(a)}
                          draggable={canMove && !a.cancelled}
                          onDragStart={() => {
                            dragging.current = a.applicant_id;
                            setAnnounce(`Picked up ${a.name}. Drop on a stage to move.`);
                          }}
                          onDragEnd={() => {
                            autoScroll.stop();
                            dragging.current = null;
                            setDragOver(null);
                          }}
                          onKeyMove={canMove && !a.cancelled ? (dir) => keyMove(a, dir) : undefined}
                        />
                      </li>
                    ))}
                    {cards.length === 0 && <li className="grid h-20 place-items-center rounded-[var(--radius-control)] border border-dashed text-xs text-muted-foreground/80">No applicants</li>}
                  </ul>
                </section>
              );
            })}
          </div>
          </div>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {move && (
        <MoveDialog
          demandId={demand.demand_id}
          move={move}
          onClose={(moved) => {
            if (moved) setAnnounce(`${move.applicant.name} moved to ${move.stage.label}.`);
            setMove(null);
          }}
        />
      )}
    </div>
  );
}

function BoardCard({
  applicant: a,
  position,
  draggable,
  onDragStart,
  onDragEnd,
  onKeyMove,
}: {
  applicant: DemandApplicantSummary;
  position: string | null;
  draggable: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onKeyMove?: (dir: -1 | 1) => void;
}) {
  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", a.applicant_id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      tabIndex={0}
      aria-label={`${a.name || "Applicant"}, ${a.status ? STATUS_LABELS[a.status] : "no status"}. Press Enter to open${onKeyMove ? ", left or right arrow to move" : ""}.`}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) {
          e.preventDefault();
          e.currentTarget.querySelector<HTMLAnchorElement>("a[href]")?.click();
          return;
        }
        if (!onKeyMove) return;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          onKeyMove(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onKeyMove(-1);
        }
      }}
      className={cn(
        "group rounded-[var(--radius-control)] border bg-card p-3 shadow-xs transition-[box-shadow,transform,border-color] duration-200 ease-out outline-none hover:-translate-y-px hover:border-ring/30 hover:shadow-soft focus-visible:ring-2 focus-visible:ring-ring",
        draggable && "cursor-grab active:cursor-grabbing",
        a.cancelled && "opacity-60",
      )}
    >
      <div className="flex items-start gap-2">
        <Avatar name={a.name ?? undefined} className="size-7 text-[10px]" />
        <div className="min-w-0 flex-1">
          <Link to={`/applicants/${a.applicant_id}`} className="block truncate text-sm font-medium hover:underline" draggable={false} tabIndex={-1}>
            {a.name || "Unnamed"}
          </Link>
          <p className="tabular truncate text-xs text-muted-foreground">{a.pp_number || "—"}</p>
        </div>
        {draggable && <GripVertical className="size-4 shrink-0 text-muted-foreground/50 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {position && <span className="truncate rounded bg-muted px-1.5 py-0.5 text-[11px]">{position}</span>}
        {a.selection && <SelectionPill selection={a.selection} />}
        {a.cancelled && (
          <Pill tone="red" dot={false}>
            Cancelled
          </Pill>
        )}
      </div>
      {a.status && <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{STATUS_LABELS[a.status]}</p>}
    </div>
  );
}

/** Small confirm with remarks before a status change (spec 6.8). */
function MoveDialog({ demandId, move, onClose }: { demandId: string; move: Move; onClose: (moved: boolean) => void }) {
  const update = useUpdateStatus();
  const options = move.stage.statuses.filter((s) => s !== move.applicant.status);
  const [status, setStatus] = useState<string | null>(options.length === 1 ? options[0] : null);
  const [remarks, setRemarks] = useState("");
  useEffect(() => setStatus(options.length === 1 ? options[0] : null), [move]); // eslint-disable-line react-hooks/exhaustive-deps

  const confirm = () => {
    if (!status) return;
    update.mutate({
      applicantId: move.applicant.applicant_id,
      demandId,
      status: status as ApplicantDemandStatus,
      remarks,
      previous: move.applicant.status ?? undefined,
    });
    onClose(true);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Move {move.applicant.name || "applicant"} to {move.stage.label}
          </DialogTitle>
          <DialogDescription className="flex items-center gap-2">
            Now: <StatusPill status={move.applicant.status} />
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="New status" required hint={options.length > 1 ? `${move.stage.label} has ${options.length} statuses. Pick the exact one.` : undefined}>
            <Combobox value={status} onChange={setStatus} options={options.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} placeholder="Select status" />
          </Field>
          <Field label="Remarks" hint="Optional. Saved to the timeline.">
            <Textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) confirm();
              }}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button onClick={() => onClose(false)}>Cancel</Button>
          <Button variant="primary" disabled={!status} onClick={confirm}>
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Tracks whether a horizontal scroller has more content to the left or right, and pages it by about one viewport. */
function useScrollEdges(ref: RefObject<HTMLDivElement | null>, active: boolean) {
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [ref, active]);
  const scrollBy = (dir: -1 | 1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * Math.max(280, el.clientWidth * 0.8), behavior: "smooth" });
  };
  return { ...edges, scrollBy };
}

function ScrollArrow({ side, show, onClick }: { side: "left" | "right"; show: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="icon-sm"
      tabIndex={-1}
      aria-label={side === "left" ? "Scroll to earlier stages" : "Scroll to later stages"}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 z-20 -translate-y-1/2 rounded-full shadow-soft transition-[opacity,scale] duration-200",
        side === "left" ? "left-1" : "right-1",
        show ? "scale-100 opacity-100" : "pointer-events-none scale-90 opacity-0",
      )}
    >
      {side === "left" ? <ChevronLeft /> : <ChevronRight />}
    </Button>
  );
}

/**
 * Edge auto-scroll for drag and drop. Native drag events do not scroll overflow containers, so while a card is
 * dragged near the board's left or right edge the board scrolls sideways, and near a column's top or bottom
 * that column scrolls. Speed grows the closer the pointer is to the edge. Snap is paused so it cannot fight.
 */
function useDragAutoScroll(ref: RefObject<HTMLDivElement | null>) {
  const state = useRef({ x: 0, y: 0, last: 0, frame: 0, running: false });

  const stop = () => {
    const st = state.current;
    st.running = false;
    cancelAnimationFrame(st.frame);
    if (ref.current) ref.current.style.scrollSnapType = "";
  };

  const tick = () => {
    const st = state.current;
    const el = ref.current;
    // dragover fires continuously while dragging over the board; silence means the pointer left or the drag ended.
    if (!el || performance.now() - st.last > 150) return stop();

    const r = el.getBoundingClientRect();
    const zone = Math.min(120, r.width / 4);
    const speed = (d: number) => Math.ceil(((zone - d) / zone) ** 2 * 26);
    if (st.x < r.left + zone) el.scrollBy({ left: -speed(Math.max(0, st.x - r.left)), behavior: "instant" });
    else if (st.x > r.right - zone) el.scrollBy({ left: speed(Math.max(0, r.right - st.x)), behavior: "instant" });

    const col = document.elementFromPoint(st.x, st.y)?.closest("section")?.querySelector("ul");
    if (col && el.contains(col) && col.scrollHeight > col.clientHeight) {
      const c = col.getBoundingClientRect();
      const vz = Math.min(80, c.height / 4);
      const vs = (d: number) => Math.ceil(((vz - d) / vz) ** 2 * 18);
      if (st.y < c.top + vz && st.y >= c.top - 44) col.scrollBy({ top: -vs(Math.max(0, st.y - c.top)), behavior: "instant" });
      else if (st.y > c.bottom - vz) col.scrollBy({ top: vs(Math.max(0, c.bottom - st.y)), behavior: "instant" });
    }
    st.frame = requestAnimationFrame(tick);
  };

  const track = (x: number, y: number) => {
    const st = state.current;
    st.x = x;
    st.y = y;
    st.last = performance.now();
    if (!st.running) {
      st.running = true;
      if (ref.current) ref.current.style.scrollSnapType = "none";
      st.frame = requestAnimationFrame(tick);
    }
  };

  useEffect(() => () => cancelAnimationFrame(state.current.frame), []);
  return { track, stop };
}

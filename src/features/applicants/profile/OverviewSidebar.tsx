import { useState, type ReactNode } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { ArchiveRestore, Check, Copy, FileText, Languages, Package, Plus, ScanLine, X } from "lucide-react";
import type { ApplicantDetail } from "@/api/types";
import { useSessionUser } from "@/auth/session";
import { useCan } from "@/auth/useCan";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/shared/Pills";
import { formatDate, parseDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { agencyLabel } from "../model";
import { useUpdateApplicant, useUpdateCustody } from "../mutations";

/** Right column of the Overview tab: record facts, languages and passport custody. */
export function OverviewSidebar({ applicant }: { applicant: ApplicantDetail }) {
  return (
    <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-4 lg:self-start">
      <RecordCard applicant={applicant} />
      <LanguagesCard applicant={applicant} />
      <CustodyCard applicant={applicant} />
    </aside>
  );
}

function SideCard({ title, icon, children, action }: { title: string; icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex h-12 items-center gap-2 border-b px-4">
        <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </Card>
  );
}

/* ---------- Record: who registered the applicant and when ---------- */

function RecordCard({ applicant }: { applicant: ApplicantDetail }) {
  const p = applicant.personal;
  const scanned = parseDate(p.scanned_date);
  const files = new Set([...(applicant.related_files_info ?? []).map((f) => f.file_name), ...(applicant.related_files ?? [])]).size;

  return (
    <SideCard title="Record" icon={<ScanLine />}>
      <dl className="divide-y text-sm">
        <Row label="Scanned on">
          {scanned ? (
            <span className="flex flex-col items-end">
              <span>{formatDate(p.scanned_date)}</span>
              <span className="text-xs text-muted-foreground">{formatDistanceToNowStrict(scanned, { addSuffix: true })}</span>
            </span>
          ) : (
            <Muted />
          )}
        </Row>
        <Row label="Scanned by">
          {p.scanned_by ? (
            <span className="flex min-w-0 items-center gap-2">
              <Avatar name={p.scanned_by} className="size-5 text-[9px]" />
              <span className="truncate" title={p.scanned_by}>
                {p.scanned_by}
              </span>
            </span>
          ) : (
            <Muted />
          )}
        </Row>
        <Row label="Agency">
          <span className="truncate" title={agencyLabel(p.agency_name)}>
            {agencyLabel(p.agency_name)}
          </span>
        </Row>
        <Row label="Files">
          <span className="flex items-center gap-1.5">
            <FileText className="size-3.5 text-muted-foreground" />
            <span className="tabular">{files}</span>
          </span>
        </Row>
        <Row label="Applicant ID">
          <CopyValue value={applicant.applicant_id} />
        </Row>
      </dl>
    </SideCard>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 justify-end text-right font-medium">{children}</dd>
    </div>
  );
}

const Muted = () => <span className="font-normal text-muted-foreground">—</span>;

function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title="Copy"
      onClick={() => {
        void navigator.clipboard?.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="group -mr-1 flex min-w-0 items-center gap-1.5 rounded px-1 font-mono text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <span className="truncate">{value}</span>
      {copied ? <Check className="size-3.5 shrink-0 text-status-green-fg" /> : <Copy className="size-3.5 shrink-0 opacity-60 group-hover:opacity-100" />}
    </button>
  );
}

/* ---------- Languages: chips, added and removed in place ---------- */

function LanguagesCard({ applicant }: { applicant: ApplicantDetail }) {
  const can = useCan();
  const p = applicant.personal;
  const canEdit = can("applicant.edit") && !p.cancelled;
  const update = useUpdateApplicant(applicant.applicant_id);
  const langs = (p.languages ?? []).filter(Boolean);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");

  const save = (next: string[]) => update.mutate({ personal: { languages: next } });
  const add = () => {
    const v = text.trim().replace(/\s+/g, " ");
    if (v && !langs.some((l) => l.toLowerCase() === v.toLowerCase())) save([...langs, v]);
    setText("");
    setAdding(false);
  };

  return (
    <SideCard
      title="Languages"
      icon={<Languages />}
      action={
        canEdit && !adding ? (
          <Button variant="ghost" size="sm" className="-mr-2 h-7 px-2" onClick={() => setAdding(true)}>
            <Plus /> Add
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-3 p-4">
        {langs.length === 0 && !adding ? (
          <p className="text-sm text-muted-foreground">No languages recorded.</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {langs.map((l) => (
              <li key={l} className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border bg-muted/60 pr-1 pl-2.5 text-[13px]">
                <span className="truncate">{l}</span>
                {canEdit ? (
                  <button
                    type="button"
                    aria-label={`Remove ${l}`}
                    disabled={update.isPending}
                    onClick={() => save(langs.filter((x) => x !== l))}
                    className="grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                ) : (
                  <span className="w-1.5" />
                )}
              </li>
            ))}
          </ul>
        )}
        {adding && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && (setAdding(false), setText(""))}
              placeholder="e.g. English"
              aria-label="Language"
              className="h-8"
            />
            <Button type="submit" size="sm" variant="primary" disabled={!text.trim()} loading={update.isPending}>
              Add
            </Button>
          </form>
        )}
      </div>
    </SideCard>
  );
}

/* ---------- Passport custody: collected / released timeline ---------- */

function CustodyCard({ applicant }: { applicant: ApplicantDetail }) {
  const can = useCan();
  const user = useSessionUser();
  const custody = useUpdateCustody();
  const p = applicant.personal;
  const info = p.passport_collection_info;
  const status = info?.passport_status;
  const canCustody = can("applicant.custody") && !p.cancelled;
  const by = user?.name || user?.email || "";

  const steps = [
    { key: "collected", label: "Collected by agency", date: info?.passport_collected_date, who: info?.passport_collected_by, done: Boolean(info?.passport_collected_date) },
    { key: "released", label: "Released to applicant", date: info?.passport_released_date, who: info?.passport_released_by, done: Boolean(info?.passport_released_date) },
  ];

  return (
    <SideCard
      title="Passport custody"
      icon={<Package />}
      action={status === "COLLECTED" ? <Pill tone="blue">With agency</Pill> : status === "RELEASED" ? <Pill tone="green">Released</Pill> : <Pill tone="grey">Not collected</Pill>}
    >
      <ol className="space-y-0 px-4 pt-4">
        {steps.map((s, i) => (
          <li key={s.key} className="relative flex gap-3 pb-4">
            {i < steps.length - 1 && <span aria-hidden className={cn("absolute top-5 bottom-0 left-[7px] w-px", s.done ? "bg-primary/40" : "bg-border")} />}
            <span
              aria-hidden
              className={cn("mt-0.5 grid size-[15px] shrink-0 place-items-center rounded-full border-2", s.done ? "border-primary bg-primary" : "border-border bg-card")}
            >
              {s.done && <Check className="size-2.5 text-primary-foreground" strokeWidth={3} />}
            </span>
            <div className="min-w-0 text-sm">
              <p className={cn("font-medium", !s.done && "text-muted-foreground")}>{s.label}</p>
              <p className="truncate text-xs text-muted-foreground">{s.done ? [formatDate(s.date), s.who].filter(Boolean).join(" · ") : "Not yet"}</p>
            </div>
          </li>
        ))}
      </ol>
      {canCustody && (
        <div className="border-t p-3">
          {status === "COLLECTED" ? (
            <Button
              size="sm"
              className="w-full"
              loading={custody.isPending}
              onClick={() => custody.mutate({ applicantId: applicant.applicant_id, action: "released", by, previous: "collected" })}
            >
              <ArchiveRestore /> Release passport
            </Button>
          ) : (
            <Button
              size="sm"
              className="w-full"
              loading={custody.isPending}
              onClick={() =>
                custody.mutate({ applicantId: applicant.applicant_id, action: "collected", by, previous: status === "RELEASED" ? "released" : undefined })
              }
            >
              <Package /> Collect passport
            </Button>
          )}
        </div>
      )}
    </SideCard>
  );
}

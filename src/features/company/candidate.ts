import { useCallback, useEffect, useRef, useState } from "react";
import { differenceInMonths } from "date-fns";
import { toast } from "sonner";
import * as ep from "@/api/endpoints";
import { keys } from "@/api/keys";
import { useCvTemplates } from "@/api/queries";
import type { ApplicantDetail, DemandApplicantSummary, SelectionStatus, WorkExperience } from "@/api/types";
import { useCan } from "@/auth/useCan";
import { downloadFile, fullName } from "@/features/applicants/model";
import { patchDemand, patchDemandDetail } from "@/features/applicants/mutations";
import { findCountry } from "@/lib/countries";
import { parseDate } from "@/lib/format";
import { useOptimisticMutation } from "@/lib/optimistic";
import { NATIONALITY_LABELS } from "@/lib/status";

/* ---------- Decision (selection) ---------- */

/** How the Company sees a candidate's selection. Processing and "not set" are both "To review". */
export type Decision = "review" | "SELECTED" | "REJECTED" | "REVOKED" | "none";
/**
 * Processing or not set means "To review" while the demand is open. On a completed or cancelled demand
 * nothing is waiting any more, so it reads "No decision" (and is not counted as to review).
 */
export const decisionOf = (s?: SelectionStatus | null, demandStatus?: string | null): Decision =>
  s && s !== "PROCESSING" ? s : demandStatus && demandStatus !== "ACTIVE" ? "none" : "review";

export const DECISION_META: Record<Decision, { label: string; tone: "amber" | "green" | "red" | "grey" }> = {
  review: { label: "To review", tone: "amber" },
  none: { label: "No decision", tone: "grey" },
  SELECTED: { label: "Selected", tone: "green" },
  REJECTED: { label: "Rejected", tone: "red" },
  REVOKED: { label: "Revoked", tone: "grey" },
};

interface DecideVars {
  applicantId: string;
  demandId: string;
  name: string;
  selection: SelectionStatus;
  previous?: SelectionStatus | null;
}

const VERB: Record<SelectionStatus, string> = { SELECTED: "selected", REJECTED: "rejected", REVOKED: "revoked", PROCESSING: "back to review" };

/**
 * Select, Reject and Revoke for Company (spec 6.9). Sends `{ selection }` only, never remarks (F7, B9).
 * Optimistic on both the applicant and the demand caches, with Undo. A candidate who had no selection yet
 * is undone back to Processing, the API's "waiting for a decision" value (selection cannot be cleared).
 */
export function useDecide() {
  return useOptimisticMutation<DecideVars>({
    mutationFn: (v) => ep.applicants.updateStatus(v.applicantId, v.demandId, { selection: v.selection }),
    patches: (v) => [patchDemand(v.applicantId, v.demandId, { selection: v.selection }), patchDemandDetail(v.demandId, v.applicantId, { selection: v.selection })],
    invalidate: (v) => [keys.demand(v.demandId), keys.applicant(v.applicantId)],
    message: (v) => `${v.name} ${VERB[v.selection]}`,
    undo: (v) => {
      const back = v.previous ?? "PROCESSING";
      return back !== v.selection ? { ...v, selection: back, previous: v.selection } : undefined;
    },
  });
}

/** Company may decide only while the demand is open and the candidate is not withdrawn. */
export function useCanDecide(a: DemandApplicantSummary, demandStatus?: string | null) {
  const can = useCan();
  return can("application.selection") && !a.cancelled && demandStatus === "ACTIVE";
}

/* ---------- Profile facts ---------- */

export function candidateName(a: { name?: string | null }, detail?: ApplicantDetail) {
  return fullName(detail?.personal) || a.name || "Candidate";
}

const months = (e: WorkExperience) => {
  const start = parseDate(e.start_date);
  if (!start) return 0;
  const end = parseDate(e.end_date) ?? new Date();
  return Math.max(0, differenceInMonths(end, start));
};

/** Months to a short duration, rounded to the nearest half year from one year up: 35 months is "3 yrs". */
export function formatDuration(m: number) {
  if (m < 1) return null;
  if (m < 12) return `${m} mo`;
  const years = Math.round(m / 6) / 2;
  return `${years} yr${years === 1 ? "" : "s"}`;
}

export const countryName = (code?: string | null) => (code ? (findCountry(code)?.name ?? code) : null);

/**
 * One line a recruiter can scan: total experience, time abroad, and the most recent job.
 * "Abroad" means outside the candidate's own country.
 */
export function experienceSummary(detail?: ApplicantDetail) {
  const list = [...(detail?.personal.work_experiences ?? [])].filter((e) => e.company || e.position);
  if (!list.length) return null;
  const home = NATIONALITY_LABELS[detail?.personal.nationality?.toUpperCase() ?? ""]?.iso;
  const total = list.reduce((n, e) => n + months(e), 0);
  const abroad = list.filter((e) => e.country && home && e.country.toUpperCase() !== home);
  const abroadMonths = abroad.reduce((n, e) => n + months(e), 0);
  const latest = list.sort((a, b) => (b.end_date ?? "9999").localeCompare(a.end_date ?? "9999"))[0];
  const abroadCountries = [...new Set(abroad.map((e) => countryName(e.country)).filter(Boolean))];
  return {
    total: formatDuration(total),
    abroad: abroadMonths ? `${formatDuration(abroadMonths)} abroad${abroadCountries.length ? ` (${abroadCountries.join(", ")})` : ""}` : null,
    latest: [latest.position, latest.company && `at ${latest.company}`].filter(Boolean).join(" ") || null,
    jobs: list.length,
  };
}

/* ---------- Photo ---------- */

// Photo lookup lives with the applicant code so staff and company screens agree on which file is the photo.
export { photoFileOf, usePhotoUrl } from "@/features/applicants/photo";

/* ---------- CV ---------- */

const safe = (s: string) => s.replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "cv";

/** Download the CV built from a template (GET /applicants/{id}/cv). Templates come from the cached list. */
export function useCvDownload() {
  const templates = useCvTemplates();
  const [busy, setBusy] = useState<string | null>(null);
  const download = useCallback(async (applicantId: string, name: string, cv: { cv_id: string; cv_name: string }) => {
    setBusy(applicantId);
    try {
      const html = await ep.applicants.cv(applicantId, cv.cv_id);
      downloadFile(html, `${safe(name)}_${safe(cv.cv_name)}.html`, "text/html;charset=utf-8");
      toast.success(`CV downloaded`, { description: `${name} · ${cv.cv_name}` });
    } catch {
      toast.error("Could not build the CV", { description: "Try again, or pick another template." });
    } finally {
      setBusy(null);
    }
  }, []);
  return { templates: templates.data ?? [], loading: templates.isLoading, download, busy };
}

/* ---------- Lazy loading ---------- */

/** True once the element has come near the viewport. Cards load the applicant detail only then. */
export function useSeen<T extends Element>(rootMargin = "300px") {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") return setSeen(true);
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSeen(true), { rootMargin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen, rootMargin]);
  return [ref, seen] as const;
}

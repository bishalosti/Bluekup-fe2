import { describe, expect, it } from "vitest";
import { APPLICANT_DEMAND_STATUSES } from "@/api/types";
import { STAGES, STATUS_LABELS, stageOf } from "./status";

describe("stage grouping (spec 2.4)", () => {
  it("places every one of the 24 statuses in exactly one stage", () => {
    const all = STAGES.flatMap((s) => s.statuses);
    expect(all).toHaveLength(24);
    expect(new Set(all).size).toBe(24);
    for (const s of APPLICANT_DEMAND_STATUSES) expect(stageOf(s)).toBeDefined();
  });
  it("labels every status", () => {
    for (const s of APPLICANT_DEMAND_STATUSES) expect(STATUS_LABELS[s]).toBeTruthy();
  });
  it("maps examples", () => {
    expect(stageOf("VISA_RECEIVED")?.id).toBe("visa");
    expect(stageOf("NOT_DEPLOYED")?.id).toBe("exceptions");
    expect(stageOf("DEPLOYED")?.tone).toBe("green");
  });
});

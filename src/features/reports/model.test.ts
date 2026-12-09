import { describe, expect, it } from "vitest";
import type { Demand } from "@/api/types";
import { demandPositionIds, effectiveStatuses, hiddenFor, PRESETS, REPORT_COLUMNS, reportBody, type ReportFilters } from "./model";

const base: ReportFilters = { demandIds: [], positionIds: [], stages: [], statuses: [] };
const demands = [
  { demand_id: "d1", company_id: "c1", positions: [{ demand_position_id: "dp1", position_id: "welder" }, { demand_position_id: "dp2", position_id: "driver" }] },
  { demand_id: "d2", company_id: "c2", positions: [{ demand_position_id: "dp3", position_id: "welder" }] },
] as unknown as Demand[];

describe("reports model", () => {
  it("expands stages to statuses and keeps single statuses", () => {
    expect(effectiveStatuses({ stages: ["pcc"], statuses: ["DEPLOYED", "PCC_ISSUED"] }).sort()).toEqual(["DEPLOYED", "PCC_ISSUED", "PCC_RECEIVED"]);
  });

  it("maps catalogue positions to demand positions in scope", () => {
    expect(demandPositionIds({ ...base, positionIds: ["welder"] }, demands)).toEqual(["dp1", "dp3"]);
    expect(demandPositionIds({ ...base, positionIds: ["welder"], companyId: "c1" }, demands)).toEqual(["dp1"]);
    expect(demandPositionIds({ ...base, positionIds: ["mason"] }, demands)).toBeNull();
    expect(demandPositionIds(base, undefined)).toEqual([]);
  });

  it("builds a report body without empty arrays", () => {
    expect(reportBody({ ...base, stages: ["travel"], selection: "SELECTED" }, [])).toEqual({
      company_id: undefined,
      demand_ids: undefined,
      demand_position_ids: undefined,
      statuses: ["TICKET_ISSUED"],
      selection: "SELECTED",
      agency_id: undefined,
      start_date: undefined,
      end_date: undefined,
    });
  });

  it("shows the applicant email, never the referrer, in the candidate list", () => {
    const email = REPORT_COLUMNS.find((c) => c.id === "email")!;
    expect(email.get({ applicant_id: "a", email: "me@x.com", refer: "Agent" })).toBe("me@x.com");
    expect(PRESETS.candidates.columns).toContain("email");
    expect(hiddenFor("travel")).not.toContain("flight_date");
  });
});

import { describe, expect, it } from "vitest";
import type { ApplicantDetail } from "@/api/types";
import { decisionOf, experienceSummary, formatDuration, photoFileOf } from "./candidate";
import { isToReview } from "./portfolio";

const applicant = (personal: Partial<ApplicantDetail["personal"]>, files: ApplicantDetail["related_files_info"] = []): ApplicantDetail => ({
  applicant_id: "a1",
  personal: { pp_number: "PA1", ...personal },
  demands: [],
  related_files: [],
  related_files_info: files,
});

describe("decisionOf", () => {
  it("treats Processing and unset as To review on an open demand", () => {
    expect(decisionOf("PROCESSING", "ACTIVE")).toBe("review");
    expect(decisionOf(null, "ACTIVE")).toBe("review");
  });
  it("shows No decision once the demand is closed", () => {
    expect(decisionOf("PROCESSING", "COMPLETED")).toBe("none");
    expect(decisionOf(undefined, "CANCELLED")).toBe("none");
  });
  it("keeps real decisions whatever the demand status", () => {
    expect(decisionOf("SELECTED", "COMPLETED")).toBe("SELECTED");
    expect(decisionOf("REVOKED", "ACTIVE")).toBe("REVOKED");
  });
});

describe("isToReview", () => {
  it("never counts withdrawn candidates", () => {
    expect(isToReview({ applicant_id: "x", selection: "PROCESSING", cancelled: true })).toBe(false);
    expect(isToReview({ applicant_id: "x", selection: null })).toBe(true);
    expect(isToReview({ applicant_id: "x", selection: "SELECTED" })).toBe(false);
  });
});

describe("formatDuration", () => {
  it("rounds to the nearest half year from one year", () => {
    expect(formatDuration(0)).toBeNull();
    expect(formatDuration(7)).toBe("7 mo");
    expect(formatDuration(12)).toBe("1 yr");
    expect(formatDuration(35)).toBe("3 yrs");
    expect(formatDuration(31)).toBe("2.5 yrs");
  });
});

describe("experienceSummary", () => {
  it("adds up jobs and time abroad relative to the candidate's own country", () => {
    const s = experienceSummary(
      applicant({
        nationality: "NEPALESE",
        work_experiences: [
          { company: "Al Noor", position: "Welder", country: "AE", start_date: "2019-01-01", end_date: "2022-01-01" },
          { company: "Everest", position: "Helper", country: "NP", start_date: "2017-01-01", end_date: "2018-12-31" },
        ],
      }),
    );
    expect(s?.total).toBe("5 yrs");
    expect(s?.abroad).toBe("3 yrs abroad (United Arab Emirates)");
    expect(s?.latest).toBe("Welder at Al Noor");
  });
  it("returns null with no experience", () => {
    expect(experienceSummary(applicant({ work_experiences: [] }))).toBeNull();
  });
});

describe("photoFileOf", () => {
  it("finds an image named as a photo and ignores other files", () => {
    expect(photoFileOf(applicant({}, [{ file_name: "offer_letter.pdf", document_name: "offer_letter" }]))).toBeUndefined();
    expect(photoFileOf(applicant({}, [{ file_name: "scan.jpg", document_name: "passport" }]))).toBeUndefined();
    expect(photoFileOf(applicant({}, [{ file_name: "img_1.png", document_name: "Photo" }]))).toBe("img_1.png");
    expect(photoFileOf(applicant({}, [{ file_name: "pp_size_photo.jpeg" }]))).toBe("pp_size_photo.jpeg");
  });
});

import { describe, expect, it } from "vitest";
import { can, isOwnScoped } from "./permissions";
import { roleFromGroups } from "./claims";

describe("roleFromGroups (SRS 2.1 priority)", () => {
  it("picks the highest-priority group", () => {
    expect(roleFromGroups(["company", "agency"])).toBe("agency");
    expect(roleFromGroups(["admin", "super_admin"])).toBe("super_admin");
    expect(roleFromGroups(["super_agency", "agency"])).toBe("super_agency");
  });
  it("returns null without a known group", () => {
    expect(roleFromGroups(undefined)).toBeNull();
    expect(roleFromGroups(["viewer"])).toBeNull();
  });
});

describe("permission map (spec 5.2)", () => {
  it("payment is Admin and Super Admin only", () => {
    expect(can("admin", "application.payment")).toBe(true);
    expect(can("super_admin", "application.payment")).toBe(true);
    expect(can("agency", "application.payment")).toBe(false);
    expect(can("super_agency", "application.payment")).toBe(false);
  });
  it("Company may only change selection", () => {
    expect(can("company", "application.selection")).toBe(true);
    expect(can("company", "application.edit")).toBe(false);
    expect(can("company", "applicant.delete")).toBe(false);
  });
  it("Super Agency and Agency can delete applicants (spec 10 #15, #16)", () => {
    expect(can("super_agency", "applicant.delete")).toBe(true);
    expect(can("agency", "applicant.delete")).toBe(true);
  });
  it("Super Agency cannot edit demands, positions or agencies (spec 10 #15)", () => {
    expect(can("super_agency", "demand.edit")).toBe(false);
    expect(can("super_agency", "position.manage")).toBe(false);
    expect(can("super_agency", "agency.manage")).toBe(false);
  });
  it("own-scoped grants", () => {
    expect(isOwnScoped("agency", "applicant.files.delete")).toBe(true);
    expect(isOwnScoped("admin", "applicant.files.delete")).toBe(false);
    expect(isOwnScoped("admin", "tenant.manage")).toBe(true);
  });
  it("email logs never for Company (spec 6.9)", () => {
    expect(can("company", "demand.email.logs")).toBe(false);
  });
  it("navigation follows spec 5.1", () => {
    expect(can("company", "page.calendar")).toBe(false);
    expect(can("agency", "page.agencies")).toBe(false);
    expect(can("super_agency", "page.positions")).toBe(true);
    expect(can("admin", "page.tenants")).toBe(false);
    expect(can("super_admin", "page.platformUsers")).toBe(false);
  });
  it("no role means no access", () => {
    expect(can(null, "page.home")).toBe(false);
  });
});

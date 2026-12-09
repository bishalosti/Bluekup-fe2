import { describe, expect, it } from "vitest";
import { daysLeftText, fillSample, subscriptionOf } from "./tenant";

const today = new Date(2026, 11, 9);
const iso = (days: number) => {
  const d = new Date(today);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

describe("subscriptionOf (spec 6.14)", () => {
  it("is none without an end date", () => expect(subscriptionOf({ subscription_end_date: null }, today).status).toBe("none"));
  it("is expired when the end date is past", () => expect(subscriptionOf({ subscription_end_date: iso(-1) }, today).status).toBe("expired"));
  it("is expiring within 30 days, including today", () => {
    expect(subscriptionOf({ subscription_end_date: iso(0) }, today).status).toBe("expiring");
    expect(subscriptionOf({ subscription_end_date: iso(30) }, today).status).toBe("expiring");
  });
  it("is active beyond 30 days", () => expect(subscriptionOf({ subscription_end_date: iso(31) }, today)).toMatchObject({ status: "active", daysLeft: 31 }));
  it("describes days left", () => {
    expect(daysLeftText(-2)).toBe("Expired 2 days ago");
    expect(daysLeftText(0)).toBe("Ends today");
    expect(daysLeftText(1)).toBe("1 day left");
  });
});

describe("fillSample", () => {
  it("fills known placeholders and flags unknown ones", () => {
    const out = fillSample("<h1>{name}</h1>{nope}");
    expect(out).toContain("Sunita Tamang");
    expect(out).toContain("<mark");
  });
});

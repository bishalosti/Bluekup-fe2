import { describe, expect, it } from "vitest";
import { ApiError, messageFromBody, shouldRetry } from "./client";

describe("error normalisation (spec 8)", () => {
  it("reads message, ErrorMessage and Error bodies", () => {
    expect(messageFromBody({ message: "Applicant not found" }, 404)).toBe("Applicant not found");
    expect(messageFromBody({ Error: "Bad", ErrorMessage: "Name mismatch" }, 422)).toBe("Name mismatch");
    expect(messageFromBody({ Error: "Could not read passport" }, 400)).toBe("Could not read passport");
    expect(messageFromBody(undefined, 500)).toMatch(/went wrong/);
  });
  it("extracts the field from 400 messages", () => {
    const e = new ApiError(400, "validation", "Invalid request: 'pp_number' — required");
    expect(e.field).toBe("pp_number");
  });
  it("retries only network and server errors, at most twice", () => {
    expect(shouldRetry(0, new ApiError(0, "network", "x"))).toBe(true);
    expect(shouldRetry(1, new ApiError(500, "server", "x"))).toBe(true);
    expect(shouldRetry(2, new ApiError(500, "server", "x"))).toBe(false);
    expect(shouldRetry(0, new ApiError(403, "forbidden", "x"))).toBe(false);
    expect(shouldRetry(0, new ApiError(404, "notFound", "x"))).toBe(false);
  });
});

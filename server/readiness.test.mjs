import { describe, expect, it } from "vitest";
import { isApiReady } from "./readiness.mjs";

describe("isApiReady", () => {
  const valid = { databaseConnected: true, schemaReady: true, sessionSecret: "x".repeat(32) };

  it("reports ready only after database connectivity, schema initialization, and secret validation", () => {
    expect(isApiReady(valid)).toBe(true);
    expect(isApiReady({ ...valid, databaseConnected: false })).toBe(false);
    expect(isApiReady({ ...valid, schemaReady: false })).toBe(false);
    expect(isApiReady({ ...valid, sessionSecret: "short" })).toBe(false);
    expect(isApiReady({ ...valid, sessionSecret: undefined })).toBe(false);
  });
});

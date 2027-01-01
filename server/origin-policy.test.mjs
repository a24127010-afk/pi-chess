import { describe, expect, it } from "vitest";
import { isAllowedOrigin, parseAllowedOrigins } from "./origin-policy.mjs";

describe("origin policy", () => {
  it("accepts an exact HTTPS origin and a comma-separated allowlist", () => {
    const origins = parseAllowedOrigins("https://pichess-world.up.railway.app, https://sandbox.example");
    expect(isAllowedOrigin("https://pichess-world.up.railway.app", origins)).toBe(true);
    expect(isAllowedOrigin("https://sandbox.example", origins)).toBe(true);
  });

  it("normalizes a trailing slash without allowing paths", () => {
    expect([...parseAllowedOrigins("https://example.com/")]).toEqual(["https://example.com"]);
    expect(() => parseAllowedOrigins("https://example.com/app")).toThrow();
  });

  it("rejects non-web protocols, credentials, query strings, and malformed origins", () => {
    for (const value of [
      "javascript://example.com",
      "https://user:pass@example.com",
      "https://example.com?x=1",
      "https://example.com/#fragment",
      "not-an-origin"
    ]) expect(() => parseAllowedOrigins(value)).toThrow();
  });

  it("fails closed for missing, unknown, and non-exact origins", () => {
    const origins = parseAllowedOrigins("https://pichess-world.up.railway.app");
    expect(isAllowedOrigin("", origins)).toBe(false);
    expect(isAllowedOrigin("https://evil.example", origins)).toBe(false);
    expect(isAllowedOrigin("https://pichess-world.up.railway.app.evil.example", origins)).toBe(false);
    expect(isAllowedOrigin("https://pichess-world.up.railway.app", new Set())).toBe(false);
  });
});

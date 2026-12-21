import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./request-rate-limit.mjs";

describe("createRateLimiter", () => {
  it("allows requests up to the configured limit and then blocks", () => {
    let now = 1000;
    const limiter = createRateLimiter({ now: () => now });
    expect(limiter.consume("auth:client", 2, 1000).allowed).toBe(true);
    expect(limiter.consume("auth:client", 2, 1000).allowed).toBe(true);
    expect(limiter.consume("auth:client", 2, 1000)).toEqual({ allowed: false, retryAfterSeconds: 1 });
    now += 1001;
    expect(limiter.consume("auth:client", 2, 1000).allowed).toBe(true);
  });

  it("keeps independent clients and policies isolated", () => {
    const limiter = createRateLimiter({ now: () => 5000 });
    limiter.consume("auth:client-a", 1, 10000);
    expect(limiter.consume("auth:client-a", 1, 10000).allowed).toBe(false);
    expect(limiter.consume("auth:client-b", 1, 10000).allowed).toBe(true);
    expect(limiter.consume("rooms:client-a", 1, 10000).allowed).toBe(true);
  });

  it("bounds retained buckets and rejects invalid policies", () => {
    const limiter = createRateLimiter({ maxEntries: 2, now: () => 9000 });
    limiter.consume("a", 1, 10000);
    limiter.consume("b", 1, 10000);
    limiter.consume("c", 1, 10000);
    expect(limiter.size).toBeLessThanOrEqual(2);
    expect(() => limiter.consume("", 1, 1000)).toThrow(TypeError);
    expect(() => limiter.consume("x", 0, 1000)).toThrow(TypeError);
  });
});

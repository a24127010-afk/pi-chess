import { describe, expect, it } from "vitest";
import { calculateEloDelta } from "./elo.mjs";

describe("calculateEloDelta", () => {
  it("keeps rating changes zero-sum", () => {
    const result = calculateEloDelta(1200, 1200, "white-wins");
    expect(result).toEqual({ whiteDelta: 16, blackDelta: -16 });
  });

  it("rewards an upset more than an expected win", () => {
    const upset = calculateEloDelta(900, 1800, "white-wins");
    const expected = calculateEloDelta(1800, 900, "white-wins");
    expect(upset.whiteDelta).toBeGreaterThan(expected.whiteDelta);
  });

  it("handles draws symmetrically", () => {
    const result = calculateEloDelta(1600, 1200, "draw");
    expect(result.whiteDelta).toBeLessThan(0);
    expect(result.blackDelta).toBeGreaterThan(0);
    expect(result.whiteDelta + result.blackDelta).toBe(0);
  });

  it("rejects unsupported results and invalid ratings", () => {
    expect(() => calculateEloDelta(1200, 1200, "abandoned")).toThrow();
    expect(() => calculateEloDelta(Number.NaN, 1200, "draw")).toThrow();
  });
});

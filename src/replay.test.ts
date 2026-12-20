import { describe, expect, it } from "vitest";
import { buildReplayPosition } from "./replay";

describe("historical game replay", () => {
  it("reconstructs the exact position and highlights the latest move", () => {
    const position = buildReplayPosition(["e4", "e5", "Nf3"], 3);
    expect(position.appliedPly).toBe(3);
    expect(position.lastMove).toEqual({ from: "g1", to: "f3" });
    expect(position.turn).toBe("b");
    expect(position.moveNumber).toBe(2);
    expect(position.fen).toContain("rnbqkb1r/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R");
  });

  it("clamps the requested ply to the available history", () => {
    expect(buildReplayPosition(["e4"], 99).appliedPly).toBe(1);
    expect(buildReplayPosition(["e4"], -4).appliedPly).toBe(0);
  });

  it("stops safely at the first invalid SAN move", () => {
    const position = buildReplayPosition(["e4", "not-a-move", "e5"], 3);
    expect(position.appliedPly).toBe(1);
    expect(position.lastMove).toEqual({ from: "e2", to: "e4" });
  });

  it("keeps independently reconstructed positions isolated", () => {
    const first = buildReplayPosition(["d4", "d5"], 2);
    const second = buildReplayPosition(["e4"], 1);
    expect(first.fen).not.toBe(second.fen);
    expect(buildReplayPosition([], 0).appliedPly).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { applyRailwayOnlineMove } from "./railway-move-validation.mjs";

describe("applyRailwayOnlineMove", () => {
  it("rejects stale and replayed plies without mutating the board", () => {
    const game = new Chess();
    const before = game.fen();
    expect(applyRailwayOnlineMove(game, "w", { from: "e2", to: "e4", ply: 1 }, 0)).toEqual({ ok: false, reason: "stale-position" });
    expect(game.fen()).toBe(before);
    expect(applyRailwayOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 0).ok).toBe(true);
    const after = game.fen();
    expect(applyRailwayOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 1)).toEqual({ ok: false, reason: "stale-position" });
    expect(game.fen()).toBe(after);
  });

  it("rejects wrong-turn, malformed squares, invalid promotion and illegal moves", () => {
    expect(applyRailwayOnlineMove(new Chess(), "b", { from: "e7", to: "e5", ply: 0 }, 0)).toEqual({ ok: false, reason: "wrong-turn" });
    expect(applyRailwayOnlineMove(new Chess(), "w", { from: "z9", to: "e4", ply: 0 }, 0)).toEqual({ ok: false, reason: "invalid-square" });
    expect(applyRailwayOnlineMove(new Chess(), "w", { from: "e2", to: "e4", promotion: "x", ply: 0 }, 0)).toEqual({ ok: false, reason: "invalid-promotion" });
    expect(applyRailwayOnlineMove(new Chess(), "w", { from: "e2", to: "e5", ply: 0 }, 0)).toEqual({ ok: false, reason: "illegal-move" });
  });

  it("accepts a legal move and mutates the authoritative game once", () => {
    const game = new Chess();
    const result = applyRailwayOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 0);
    expect(result.ok).toBe(true);
    expect(game.turn()).toBe("b");
    expect(game.history()).toEqual(["e4"]);
  });
});
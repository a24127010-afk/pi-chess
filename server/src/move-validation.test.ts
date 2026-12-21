import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { applyOnlineMove } from "./move-validation";

describe("applyOnlineMove", () => {
  it("rejects stale positions without changing the board", () => {
    const game = new Chess();
    const before = game.fen();
    expect(applyOnlineMove(game, "w", { from: "e2", to: "e4", ply: 1 }, 0))
      .toEqual({ ok: false, reason: "stale-position" });
    expect(game.fen()).toBe(before);
  });

  it("rejects a move from the player who does not own the turn", () => {
    const game = new Chess();
    expect(applyOnlineMove(game, "b", { from: "e7", to: "e5", ply: 0 }, 0))
      .toEqual({ ok: false, reason: "wrong-turn" });
    expect(game.fen()).toBe(new Chess().fen());
  });

  it("rejects malformed squares and illegal chess moves", () => {
    const game = new Chess();
    expect(applyOnlineMove(game, "w", { from: "z9", to: "e4", ply: 0 }, 0))
      .toEqual({ ok: false, reason: "invalid-square" });
    expect(applyOnlineMove(game, "w", { from: "e2", to: "e5", ply: 0 }, 0))
      .toEqual({ ok: false, reason: "illegal-move" });
  });

  it("accepts one legal move and advances the authoritative position", () => {
    const game = new Chess();
    const result = applyOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 0);
    expect(result.ok).toBe(true);
    expect(game.turn()).toBe("b");
    expect(game.history()).toEqual(["e4"]);
  });

  it("rejects a duplicate after the first move advances the ply", () => {
    const game = new Chess();
    expect(applyOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 0).ok).toBe(true);
    const afterFirstMove = game.fen();
    expect(applyOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 1))
      .toEqual({ ok: false, reason: "stale-position" });
    expect(game.fen()).toBe(afterFirstMove);
  });
});

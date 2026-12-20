import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { chooseFallbackMove } from "./fallback-engine";

describe("offline fallback opponent", () => {
  it("returns a legal move for Black from the initial position", () => {
    const game = new Chess();
    game.move("e4");
    const uci = chooseFallbackMove(game.fen());
    expect(uci).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
    expect(() => game.move({
      from: uci!.slice(0, 2),
      to: uci!.slice(2, 4),
      ...(uci![4] ? { promotion: uci![4] as "q" | "r" | "b" | "n" } : {})
    })).not.toThrow();
  });

  it("takes a safe high-value capture instead of leaving the attacked piece", () => {
    const game = new Chess("7k/8/6q1/8/8/8/6R1/K7 b - - 0 1");
    expect(chooseFallbackMove(game.fen())).toBe("g6g2");
  });

  it("returns null when it is not Black's turn or the game is over", () => {
    expect(chooseFallbackMove(new Chess().fen())).toBeNull();
    const finished = new Chess();
    for (const san of ["f3", "e5", "g4", "Qh4#"]) finished.move(san);
    expect(chooseFallbackMove(finished.fen())).toBeNull();
  });

  it("returns the same move for the same position", () => {
    const game = new Chess();
    game.move("e4");
    expect(chooseFallbackMove(game.fen())).toBe(chooseFallbackMove(game.fen()));
  });

  it("handles invalid FEN safely", () => {
    expect(chooseFallbackMove("not-a-fen")).toBeNull();
  });
});

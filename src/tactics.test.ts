import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { evaluateTacticMove, tacticPuzzles } from "./tactics";

describe("interactive tactics", () => {
  it("contains valid positions with a legal solution for every puzzle", () => {
    for (const puzzle of tacticPuzzles) {
      const game = new Chess(puzzle.fen);
      const from = puzzle.solution.slice(0, 2) as never;
      const to = puzzle.solution.slice(2, 4) as never;
      expect(game.moves({ square: from, verbose: true }).some(move => move.to === to)).toBe(true);
    }
  });

  it("provides an expanded set of distinct tactical positions", () => {
    expect(tacticPuzzles).toHaveLength(6);
    expect(new Set(tacticPuzzles.map(puzzle => puzzle.id)).size).toBe(6);
    expect(new Set(tacticPuzzles.map(puzzle => puzzle.fen)).size).toBe(6);
  });

  it("recognizes the intended tactical move", () => {
    for (const puzzle of tacticPuzzles) {
      expect(evaluateTacticMove(puzzle.fen, puzzle.solution.slice(0, 2) as never, puzzle.solution.slice(2, 4) as never, puzzle.solution)).toBe("correct");
    }
  });

  it("distinguishes a legal mistake from an illegal move", () => {
    const puzzle = tacticPuzzles[0];
    expect(evaluateTacticMove(puzzle.fen, "g1", "f1", puzzle.solution)).toBe("incorrect");
    expect(evaluateTacticMove(puzzle.fen, "a1", "a8", puzzle.solution)).toBe("illegal");
  });
});

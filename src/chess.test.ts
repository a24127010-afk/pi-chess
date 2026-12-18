import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";

describe("chess rules", () => {
  it("starts with the standard initial position", () => {
    const game = new Chess();
    expect(game.fen()).toContain("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR");
    expect(game.turn()).toBe("w");
  });

  it("rejects illegal moves", () => {
    const game = new Chess();
    expect(() => game.move({ from: "e2", to: "e5" })).toThrow();
    expect(game.history()).toHaveLength(0);
  });

  it("supports castling when the path is clear", () => {
    const game = new Chess();
    for (const san of ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"]) game.move(san);
    expect(game.moves()).toContain("O-O");
    expect(game.move("O-O").san).toBe("O-O");
  });

  it("detects checkmate", () => {
    const game = new Chess();
    for (const san of ["f3", "e5", "g4", "Qh4#"]) game.move(san);
    expect(game.isCheckmate()).toBe(true);
    expect(game.turn()).toBe("w");
  });

  it("undo restores the previous position", () => {
    const game = new Chess();
    const start = game.fen();
    game.move("e4");
    game.undo();
    expect(game.fen()).toBe(start);
  });
});

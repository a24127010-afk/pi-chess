import { describe, expect, it } from "vitest";
import { describeEngineHint, parseEngineHint } from "./engine-hints";
import { Chess } from "chess.js";

describe("Stockfish training hints", () => {
  it("parses depth, centipawn evaluation and principal variation", () => {
    const hint = parseEngineHint([
      "info depth 12 seldepth 18 score cp 34 nodes 1234 pv e2e4 e7e5 g1f3"
    ], "bestmove e2e4 ponder e7e5");
    expect(hint).toEqual({
      bestMove: "e2e4",
      depth: 12,
      evaluation: "+0.34",
      principalVariation: ["e2e4", "e7e5", "g1f3"]
    });
  });

  it("converts the principal variation to standard algebraic notation", () => {
    const hint = parseEngineHint(["info depth 10 score cp 12 pv e2e4 e7e5 g1f3"], "bestmove e2e4");
    expect(describeEngineHint(hint!, new Chess().fen())).toContain("(e4)");
    expect(describeEngineHint(hint!, new Chess().fen())).toContain("e4، e5، Nf3");
  });

  it("supports mate scores and promotions", () => {
    const hint = parseEngineHint(["info depth 18 score mate 3 pv a7a8q"], "bestmove a7a8q");
    expect(hint?.evaluation).toBe("M3");
    expect(describeEngineHint(hint!)).toContain("ترقية إلى وزير");
  });

  it("ignores a missing or invalid best move", () => {
    expect(parseEngineHint([], "bestmove (none)")).toBeNull();
    expect(parseEngineHint([], "bestmove invalid")).toBeNull();
  });

  it("keeps evaluation and variation from the deepest complete search record", () => {
    const hint = parseEngineHint([
      "info depth 8 score cp 15 pv e2e4 e7e5",
      "info depth 12 score cp 42 pv d2d4 d7d5 c2c4",
      "info depth 10 score cp -90 pv g1f3 d7d5"
    ], "bestmove d2d4");
    expect(hint).toEqual({
      bestMove: "d2d4",
      depth: 12,
      evaluation: "+0.42",
      principalVariation: ["d2d4", "d7d5", "c2c4"]
    });
  });

  it("uses the latest record when Stockfish reports the same search depth", () => {
    const hint = parseEngineHint([
      "info depth 14 score cp 20 pv e2e4 e7e5",
      "info depth 14 score mate 2 pv d2d4 d7d5"
    ], "bestmove d2d4");
    expect(hint?.evaluation).toBe("M2");
    expect(hint?.principalVariation).toEqual(["d2d4", "d7d5"]);
  });

  it("does not let a deeper incomplete UCI record erase a complete hint", () => {
    const hint = parseEngineHint([
      "info depth 12 score cp 42 pv d2d4 d7d5 c2c4",
      "info depth 18 nodes 9000",
      "info depth 20 score cp 50"
    ], "bestmove d2d4 ponder d7d5");
    expect(hint).toEqual({
      bestMove: "d2d4",
      depth: 12,
      evaluation: "+0.42",
      principalVariation: ["d2d4", "d7d5", "c2c4"]
    });
  });

  it("rejects a search record whose principal variation conflicts with bestmove", () => {
    const hint = parseEngineHint([
      "info depth 16 score cp 80 pv e2e4 e7e5"
    ], "bestmove d2d4");
    expect(hint).toEqual({
      bestMove: "d2d4",
      depth: null,
      evaluation: null,
      principalVariation: []
    });
  });

  it("ignores malformed score values and accepts valid UCI whitespace", () => {
    const hint = parseEngineHint([
      "info depth 20 score cp NaN pv d2d4 d7d5",
      "info   depth 14 score mate -2 pv d2d4 d7d5"
    ], "  bestmove   d2d4   ponder d7d5  ");
    expect(hint?.depth).toBe(14);
    expect(hint?.evaluation).toBe("M-2");
    expect(hint?.principalVariation).toEqual(["d2d4", "d7d5"]);
  });

  it("rejects malformed bestmove UCI responses", () => {
    expect(parseEngineHint(["info depth 10 score cp 20 pv e2e4"], "bestmove e2e4x")).toBeNull();
    expect(parseEngineHint(["info depth 10 score cp 20 pv e2e4"], "bestmove")).toBeNull();
  });

});

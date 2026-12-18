import { describe, expect, it } from "vitest";
import { describeEngineHint, parseEngineHint } from "./engine-hints";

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

  it("supports mate scores and promotions", () => {
    const hint = parseEngineHint(["info depth 18 score mate 3 pv a7a8q"], "bestmove a7a8q");
    expect(hint?.evaluation).toBe("M3");
    expect(describeEngineHint(hint!)).toContain("ترقية إلى وزير");
  });

  it("ignores a missing or invalid best move", () => {
    expect(parseEngineHint([], "bestmove (none)")).toBeNull();
    expect(parseEngineHint([], "bestmove invalid")).toBeNull();
  });
});

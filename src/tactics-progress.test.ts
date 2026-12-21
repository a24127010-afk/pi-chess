import { describe, expect, it } from "vitest";
import {
  emptyTacticsProgress,
  readTacticsProgress,
  recordTacticsMistake,
  recordTacticsSolve
} from "./tactics-progress";

describe("tactics progress", () => {
  it("loads valid progress and repairs a missing best streak", () => {
    expect(readTacticsProgress('{"score":300,"solved":3,"streak":2}')).toEqual({
      score: 300, solved: 3, streak: 2, bestStreak: 2
    });
  });

  it("recovers safely from malformed or hostile storage data", () => {
    expect(readTacticsProgress("{broken")).toEqual(emptyTacticsProgress);
    expect(readTacticsProgress('{"score":-5,"solved":"many","streak":null}')).toEqual(emptyTacticsProgress);
  });

  it("awards points and tracks a personal best streak", () => {
    const first = recordTacticsSolve(emptyTacticsProgress);
    expect(first).toEqual({ score: 100, solved: 1, streak: 1, bestStreak: 1 });
    expect(recordTacticsSolve({ ...first, score: 200, solved: 2, streak: 4, bestStreak: 4 })).toEqual({
      score: 300, solved: 3, streak: 5, bestStreak: 5
    });
  });

  it("resets only the current streak after a mistake", () => {
    expect(recordTacticsMistake({ score: 500, solved: 5, streak: 3, bestStreak: 4 })).toEqual({
      score: 500, solved: 5, streak: 0, bestStreak: 4
    });
  });
});

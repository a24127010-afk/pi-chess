import { describe, expect, it } from "vitest";
import { describeMoveSound } from "./move-sounds";

describe("chess move sound cues", () => {
  it("distinguishes every piece type", () => {
    expect(describeMoveSound({ piece: "p" })).toBe("pawn");
    expect(describeMoveSound({ piece: "n" })).toBe("knight");
    expect(describeMoveSound({ piece: "b" })).toBe("bishop");
    expect(describeMoveSound({ piece: "r" })).toBe("rook");
    expect(describeMoveSound({ piece: "q" })).toBe("queen");
    expect(describeMoveSound({ piece: "k" })).toBe("king");
  });
  it("prioritizes special chess events", () => {
    expect(describeMoveSound({ piece: "k", flags: "k" })).toBe("castle");
    expect(describeMoveSound({ piece: "p", promotion: "q" })).toBe("promotion");
    expect(describeMoveSound({ piece: "p", flags: "e", captured: "p" })).toBe("en-passant");
    expect(describeMoveSound({ piece: "n", captured: "p" })).toBe("capture");
    expect(describeMoveSound({ piece: "q", san: "Qh7+" })).toBe("check");
    expect(describeMoveSound({ piece: "q", san: "Qh7#" })).toBe("checkmate");
  });
});

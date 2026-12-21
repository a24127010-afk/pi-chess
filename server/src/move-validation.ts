import { Chess, type Move } from "chess.js";

export type OnlineMoveInput = {
  from: string;
  to: string;
  ply: number;
  promotion?: "q" | "r" | "b" | "n";
};

export type OnlineMoveResult =
  | { ok: true; move: Move }
  | { ok: false; reason: "stale-position" | "wrong-turn" | "invalid-square" | "illegal-move" };

const SQUARE = /^[a-h][1-8]$/;

/** Apply a move only when it targets the exact authoritative server position. */
export function applyOnlineMove(
  game: Chess,
  playerColor: "w" | "b",
  input: OnlineMoveInput,
  currentPly: number
): OnlineMoveResult {
  if (!Number.isSafeInteger(input.ply) || input.ply !== currentPly) {
    return { ok: false, reason: "stale-position" };
  }
  if (game.turn() !== playerColor) return { ok: false, reason: "wrong-turn" };
  if (!SQUARE.test(input.from) || !SQUARE.test(input.to)) {
    return { ok: false, reason: "invalid-square" };
  }
  try {
    const move = game.move({ from: input.from, to: input.to, promotion: input.promotion || "q" });
    return { ok: true, move };
  } catch {
    return { ok: false, reason: "illegal-move" };
  }
}

import { Chess, type Square } from "chess.js";

export type ReplayPosition = {
  board: ReturnType<Chess["board"]>;
  fen: string;
  turn: "w" | "b";
  moveNumber: number;
  appliedPly: number;
  lastMove: { from: Square; to: Square } | null;
};

/** Rebuild a historical position from SAN moves without mutating the live game. */
export function buildReplayPosition(moves: readonly string[], requestedPly: number): ReplayPosition {
  const game = new Chess();
  const target = Math.max(0, Math.min(moves.length, Math.floor(Number.isFinite(requestedPly) ? requestedPly : 0)));
  let appliedPly = 0;
  let lastMove: ReplayPosition["lastMove"] = null;

  for (const san of moves.slice(0, target)) {
    try {
      const move = game.move(san);
      lastMove = { from: move.from, to: move.to };
      appliedPly += 1;
    } catch {
      break;
    }
  }

  return {
    board: game.board(),
    fen: game.fen(),
    turn: game.turn(),
    moveNumber: game.moveNumber(),
    appliedPly,
    lastMove
  };
}

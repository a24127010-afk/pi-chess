import { Chess, type PieceSymbol } from "chess.js";

const pieceValues: Record<PieceSymbol, number> = {
  p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000
};

function evaluateForBlack(game: Chess): number {
  if (game.isCheckmate()) return game.turn() === "w" ? 100000 : -100000;
  if (game.isDraw()) return 0;
  let score = 0;
  for (const row of game.board()) {
    for (const piece of row) {
      if (!piece) continue;
      const value = pieceValues[piece.type];
      score += piece.color === "b" ? value : -value;
    }
  }
  // A small mobility term discourages passive positions without overpowering material.
  const mobility = game.moves().length;
  return score + (game.turn() === "b" ? mobility : -mobility) * 2;
}

/**
 * Deterministic emergency opponent used only when the Stockfish worker cannot start.
 * It searches one opponent reply ahead and always returns a legal UCI move.
 */
export function chooseFallbackMove(fen: string): string | null {
  let position: Chess;
  try {
    position = new Chess(fen);
  } catch {
    return null;
  }
  if (position.isGameOver() || position.turn() !== "b") return null;

  const candidates = position.moves({ verbose: true });
  if (!candidates.length) return null;

  let bestMove: string | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const candidate of candidates) {
    const afterCandidate = new Chess(position.fen());
    afterCandidate.move({ from: candidate.from, to: candidate.to, promotion: candidate.promotion });
    let worstReplyScore = evaluateForBlack(afterCandidate);

    if (!afterCandidate.isGameOver()) {
      const replies = afterCandidate.moves({ verbose: true });
      for (const reply of replies) {
        const afterReply = new Chess(afterCandidate.fen());
        afterReply.move({ from: reply.from, to: reply.to, promotion: reply.promotion });
        worstReplyScore = Math.min(worstReplyScore, evaluateForBlack(afterReply));
      }
    }

    if (worstReplyScore > bestScore) {
      bestScore = worstReplyScore;
      bestMove = candidate.from + candidate.to + (candidate.promotion || "");
    }
  }
  return bestMove;
}

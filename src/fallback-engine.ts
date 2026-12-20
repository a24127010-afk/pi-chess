import { Chess, type PieceSymbol } from "chess.js";

const pieceValues: Record<PieceSymbol, number> = {
  p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000
};
const SEARCH_DEPTH = 3;
const MAX_SEARCH_NODES = 6500;
const CENTER = new Set(["c3", "d3", "e3", "f3", "c4", "d4", "e4", "f4", "c5", "d5", "e5", "f5", "c6", "d6", "e6", "f6"]);

type SearchState = { nodes: number };

function evaluateForBlack(game: Chess): number {
  if (game.isCheckmate()) return game.turn() === "w" ? 100000 : -100000;
  if (game.isDraw()) return 0;

  let score = 0;
  let blackBishops = 0;
  let whiteBishops = 0;
  const board = game.board();

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = board[row][col];
      if (!piece) continue;
      const sign = piece.color === "b" ? 1 : -1;
      score += sign * pieceValues[piece.type];
      const square = String.fromCharCode(97 + col) + String(8 - row);
      if (CENTER.has(square)) {
        const bonus = piece.type === "p" ? 10 : piece.type === "n" || piece.type === "b" ? 7 : 2;
        score += sign * bonus;
      }
      if (piece.type === "p") {
        const advancement = piece.color === "b" ? 6 - row : row - 1;
        score += sign * Math.max(0, advancement) * 3;
      }
      if (piece.type === "b") {
        if (piece.color === "b") blackBishops++;
        else whiteBishops++;
      }
    }
  }

  if (blackBishops >= 2) score += 25;
  if (whiteBishops >= 2) score -= 25;
  return score;
}

function orderedMoves(game: Chess) {
  return game.moves({ verbose: true }).sort((a, b) => {
    const score = (move: typeof a) =>
      (move.captured ? pieceValues[move.captured] * 10 - pieceValues[move.piece] : 0) +
      (move.promotion ? pieceValues[move.promotion] : 0) +
      (move.san.includes("+") ? 35 : 0);
    return score(b) - score(a);
  });
}

function search(game: Chess, depth: number, alpha: number, beta: number, state: SearchState): number {
  state.nodes++;
  if (game.isGameOver()) return evaluateForBlack(game);
  if (depth <= 0 || state.nodes >= MAX_SEARCH_NODES) return evaluateForBlack(game);

  const moves = orderedMoves(game);
  if (!moves.length) return evaluateForBlack(game);
  const maximizing = game.turn() === "b";
  let best = maximizing ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;

  for (const move of moves) {
    const next = new Chess(game.fen());
    next.move({ from: move.from, to: move.to, promotion: move.promotion });
    const value = search(next, depth - 1, alpha, beta, state);
    if (maximizing) {
      best = Math.max(best, value);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, value);
      beta = Math.min(beta, best);
    }
    if (beta <= alpha || state.nodes >= MAX_SEARCH_NODES) break;
  }
  return best;
}

/**
 * Deterministic emergency opponent used only when the Stockfish worker cannot start.
 * Uses bounded alpha-beta search, tactical move ordering and a lightweight positional score.
 */
export function chooseFallbackMove(fen: string): string | null {
  let position: Chess;
  try {
    position = new Chess(fen);
  } catch {
    return null;
  }
  if (position.isGameOver() || position.turn() !== "b") return null;

  const candidates = orderedMoves(position);
  if (!candidates.length) return null;

  const state: SearchState = { nodes: 0 };
  let bestMove: string | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  let alpha = Number.NEGATIVE_INFINITY;

  for (const candidate of candidates) {
    const next = new Chess(position.fen());
    next.move({ from: candidate.from, to: candidate.to, promotion: candidate.promotion });
    const score = search(next, SEARCH_DEPTH - 1, alpha, Number.POSITIVE_INFINITY, state);
    if (score > bestScore) {
      bestScore = score;
      bestMove = candidate.from + candidate.to + (candidate.promotion || "");
    }
    alpha = Math.max(alpha, bestScore);
    if (state.nodes >= MAX_SEARCH_NODES) break;
  }
  return bestMove;
}

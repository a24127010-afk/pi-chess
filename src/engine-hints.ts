import { Chess } from "chess.js";

export interface EngineHint {
  bestMove: string;
  depth: number | null;
  evaluation: string | null;
  principalVariation: string[];
}

export function parseEngineHint(infoLines: string[], bestMoveLine: string): EngineHint | null {
  const bestMove = bestMoveLine.trim().split(/\\s+/)[1];
  if (!bestMove || bestMove === "(none)" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(bestMove)) return null;

  // Keep evaluation and principal variation from the same deepest UCI info record.
  // Mixing fields from separate records can show a score that does not describe the
  // displayed line, especially while Stockfish is still searching.
  let selected: { depth: number; evaluation: string | null; principalVariation: string[] } | null = null;

  for (const line of infoLines) {
    if (!line.startsWith("info ")) continue;
    const tokens = line.trim().split(/\\s+/);
    const depthIndex = tokens.indexOf("depth");
    if (depthIndex < 0 || !/^\\d+$/.test(tokens[depthIndex + 1] || "")) continue;
    const depth = Number(tokens[depthIndex + 1]);
    if (selected && depth < selected.depth) continue;

    let evaluation: string | null = null;
    const scoreIndex = tokens.indexOf("score");
    if (scoreIndex >= 0) {
      const kind = tokens[scoreIndex + 1];
      const raw = Number(tokens[scoreIndex + 2]);
      if (Number.isFinite(raw) && kind === "cp") evaluation = (raw >= 0 ? "+" : "") + (raw / 100).toFixed(2);
      else if (Number.isFinite(raw) && kind === "mate") evaluation = "M" + String(raw);
    }

    const pvIndex = tokens.indexOf("pv");
    const principalVariation = pvIndex >= 0
      ? tokens.slice(pvIndex + 1).filter(token => /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token)).slice(0, 8)
      : [];
    selected = { depth, evaluation, principalVariation };
  }

  return {
    bestMove,
    depth: selected?.depth ?? null,
    evaluation: selected?.evaluation ?? null,
    principalVariation: selected?.principalVariation ?? []
  };
}

export function describeEngineHint(hint: EngineHint, fen = new Chess().fen()): string {
  const from = hint.bestMove.slice(0, 2);
  const to = hint.bestMove.slice(2, 4);
  const promotionNames: Record<string, string> = { q: "وزير", r: "قلعة", b: "فيل", n: "حصان" };
  const promotion = hint.bestMove[4] ? " مع ترقية إلى " + (promotionNames[hint.bestMove[4]] || "قطعة") : "";
  const score = hint.evaluation ? " · التقييم " + hint.evaluation : "";
  const depth = hint.depth ? " · عمق التحليل " + hint.depth : "";

  const game = new Chess(fen);
  const sanLine: string[] = [];
  for (const uci of hint.principalVariation) {
    try {
      const move = game.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        ...(uci[4] ? { promotion: uci[4] } : {})
      });
      sanLine.push(move.san);
    } catch { break; }
  }
  const bestSan = sanLine[0] || "";
  const line = sanLine.length > 1 ? " · الخط المتوقع: " + sanLine.join("، ") : "";
  return "أفضل نقلة مقترحة: " + from + " ← " + to + (bestSan ? " (" + bestSan + ")" : "") + promotion + score + depth + line;
}

import { Chess } from "chess.js";

export interface EngineHint {
  bestMove: string;
  depth: number | null;
  evaluation: string | null;
  principalVariation: string[];
}

export function parseEngineHint(infoLines: string[], bestMoveLine: string): EngineHint | null {
  const bestMoveMatch = bestMoveLine.trim().match(/^bestmove\\s+([a-h][1-8][a-h][1-8][qrbn]?)(?:\\s|$)/i);
  const bestMove = bestMoveMatch?.[1];
  if (!bestMove) return null;

  // A hint is only as trustworthy as the single UCI record that produced it.
  // Ignore partial/degraded records so a later depth-only or malformed line
  // cannot erase the last complete evaluation and principal variation.
  let selected: { depth: number; evaluation: string; principalVariation: string[] } | null = null;

  for (const line of infoLines) {
    if (!/^info\\s/.test(line)) continue;
    const tokens = line.trim().split(/\\s+/);
    const depthIndex = tokens.indexOf("depth");
    if (depthIndex < 0 || !/^\\d+$/.test(tokens[depthIndex + 1] || "")) continue;
    const depth = Number(tokens[depthIndex + 1]);
    if (selected && depth < selected.depth) continue;

    const scoreIndex = tokens.indexOf("score");
    if (scoreIndex < 0) continue;
    const kind = tokens[scoreIndex + 1];
    const rawToken = tokens[scoreIndex + 2];
    if (!/^-?\\d+$/.test(rawToken || "") || (kind !== "cp" && kind !== "mate")) continue;
    const raw = Number(rawToken);
    const evaluation = kind === "cp"
      ? (raw >= 0 ? "+" : "") + (raw / 100).toFixed(2)
      : "M" + String(raw);

    const pvIndex = tokens.indexOf("pv");
    if (pvIndex < 0) continue;
    const principalVariation = tokens.slice(pvIndex + 1)
      .filter(token => /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token))
      .slice(0, 8);
    if (principalVariation.length === 0 || principalVariation[0].toLowerCase() !== bestMove.toLowerCase()) continue;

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

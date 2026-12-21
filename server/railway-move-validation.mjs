export function applyRailwayOnlineMove(game, playerColor, input, currentPly) {
  if (!Number.isSafeInteger(input?.ply) || input.ply !== currentPly) return { ok: false, reason: "stale-position" };
  if ((playerColor !== "w" && playerColor !== "b") || game.turn() !== playerColor) return { ok: false, reason: "wrong-turn" };
  if (typeof input?.from !== "string" || !/^[a-h][1-8]$/.test(input.from) || typeof input?.to !== "string" || !/^[a-h][1-8]$/.test(input.to)) return { ok: false, reason: "invalid-square" };
  if (input.promotion !== undefined && !["q", "r", "b", "n"].includes(input.promotion)) return { ok: false, reason: "invalid-promotion" };
  try {
    const move = game.move({ from: input.from, to: input.to, ...(input.promotion ? { promotion: input.promotion } : {}) });
    return { ok: true, move };
  } catch { return { ok: false, reason: "illegal-move" }; }
}
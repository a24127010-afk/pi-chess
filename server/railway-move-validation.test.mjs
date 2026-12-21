import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { applyRailwayOnlineMove } from "./railway-move-validation.mjs";

test("rejects stale and replayed plies without mutating the board", () => {
  const game = new Chess();
  const before = game.fen();
  assert.deepEqual(applyRailwayOnlineMove(game, "w", { from: "e2", to: "e4", ply: 1 }, 0), { ok: false, reason: "stale-position" });
  assert.equal(game.fen(), before);
  assert.equal(applyRailwayOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 0).ok, true);
  const after = game.fen();
  assert.deepEqual(applyRailwayOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 1), { ok: false, reason: "stale-position" });
  assert.equal(game.fen(), after);
});

test("rejects wrong-turn, malformed squares, invalid promotion and illegal moves", () => {
  assert.deepEqual(applyRailwayOnlineMove(new Chess(), "b", { from: "e7", to: "e5", ply: 0 }, 0), { ok: false, reason: "wrong-turn" });
  assert.deepEqual(applyRailwayOnlineMove(new Chess(), "w", { from: "z9", to: "e4", ply: 0 }, 0), { ok: false, reason: "invalid-square" });
  assert.deepEqual(applyRailwayOnlineMove(new Chess(), "w", { from: "e2", to: "e4", promotion: "x", ply: 0 }, 0), { ok: false, reason: "invalid-promotion" });
  assert.deepEqual(applyRailwayOnlineMove(new Chess(), "w", { from: "e2", to: "e5", ply: 0 }, 0), { ok: false, reason: "illegal-move" });
});

test("accepts a legal move and mutates the authoritative game once", () => {
  const game = new Chess();
  const result = applyRailwayOnlineMove(game, "w", { from: "e2", to: "e4", ply: 0 }, 0);
  assert.equal(result.ok, true);
  assert.equal(game.turn(), "b");
  assert.deepEqual(game.history(), ["e4"]);
});
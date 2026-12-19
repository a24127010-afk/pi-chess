export function calculateEloDelta(whiteRating, blackRating, result, kFactor = 32) {
  if (!Number.isFinite(whiteRating) || !Number.isFinite(blackRating) ||
      !Number.isFinite(kFactor) || kFactor <= 0) {
    throw new TypeError("Ratings and K-factor must be finite numbers; K-factor must be positive.");
  }
  if (!["white-wins", "black-wins", "draw"].includes(result)) {
    throw new TypeError("Unsupported chess result.");
  }
  const expectedWhite = 1 / (1 + 10 ** ((blackRating - whiteRating) / 400));
  const actualWhite = result === "white-wins" ? 1 : result === "draw" ? 0.5 : 0;
  const whiteDelta = Math.round(kFactor * (actualWhite - expectedWhite));
  return { whiteDelta, blackDelta: -whiteDelta };
}

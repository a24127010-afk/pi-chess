export function createRateLimiter({ maxEntries = 10000, now = () => Date.now() } = {}) {
  const buckets = new Map();
  let operations = 0;

  function prune(currentTime) {
    for (const [key, bucket] of buckets) {
      if (currentTime - bucket.startedAt >= bucket.windowMs) buckets.delete(key);
    }
    while (buckets.size > maxEntries) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

  return {
    consume(key, limit, windowMs) {
      if (typeof key !== "string" || !key || !Number.isInteger(limit) || limit < 1 || !Number.isFinite(windowMs) || windowMs < 1) {
        throw new TypeError("A non-empty key, positive integer limit, and positive window are required.");
      }
      const currentTime = now();
      let bucket = buckets.get(key);
      if (!bucket || currentTime - bucket.startedAt >= bucket.windowMs) {
        bucket = { startedAt: currentTime, windowMs, count: 0 };
        buckets.set(key, bucket);
      }
      if (bucket.count >= limit) {
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.startedAt + bucket.windowMs - currentTime) / 1000)) };
      }
      bucket.count += 1;
      if (++operations % 128 === 0 || buckets.size > maxEntries) prune(currentTime);
      return { allowed: true, remaining: Math.max(0, limit - bucket.count), retryAfterSeconds: 0 };
    },
    clear() { buckets.clear(); operations = 0; },
    get size() { return buckets.size; }
  };
}

export function createRematchConsensus({ maxRooms = 10000, ttlMs = 600000, now = () => Date.now() } = {}) {
  const rooms = new Map();
  function prune(currentTime) {
    for (const [roomId, entry] of rooms) {
      if (entry.expiresAt <= currentTime) rooms.delete(roomId);
    }
    while (rooms.size > maxRooms) {
      const oldestRoomId = rooms.keys().next().value;
      if (oldestRoomId === undefined) break;
      rooms.delete(oldestRoomId);
    }
  }
  return {
    vote(roomId, uid) {
      if (typeof roomId !== "string" || !roomId || typeof uid !== "string" || !uid) {
        throw new TypeError("A room ID and authenticated player ID are required.");
      }
      const currentTime = now();
      let entry = rooms.get(roomId);
      if (!entry || entry.expiresAt <= currentTime) {
        entry = { players: new Set(), expiresAt: currentTime + ttlMs };
        rooms.set(roomId, entry);
      }
      entry.players.add(uid);
      prune(currentTime);
      return { ready: entry.players.size >= 2, votes: entry.players.size, expiresAt: entry.expiresAt };
    },
    clear(roomId) { rooms.delete(roomId); },
    get size() { return rooms.size; }
  };
}

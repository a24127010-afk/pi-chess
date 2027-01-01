export function parseAllowedOrigins(value = "") {
  if (typeof value !== "string") return new Set();
  const origins = new Set();
  for (const entry of value.split(",")) {
    const candidate = entry.trim();
    if (!candidate) continue;
    let parsed;
    try {
      parsed = new URL(candidate);
    } catch {
      throw new TypeError("ALLOWED_ORIGINS must contain valid absolute origins.");
    }
    if (!["http:", "https:"].includes(parsed.protocol) ||
        parsed.origin !== candidate.replace(/\/$/, "") ||
        parsed.username || parsed.password || parsed.pathname !== "/" ||
        parsed.search || parsed.hash) {
      throw new TypeError("ALLOWED_ORIGINS entries must be exact http(s) origins without paths or credentials.");
    }
    origins.add(parsed.origin);
  }
  return origins;
}

export function isAllowedOrigin(origin, allowedOrigins) {
  if (typeof origin !== "string" || !origin) return false;
  if (!(allowedOrigins instanceof Set)) return false;
  return allowedOrigins.has(origin);
}

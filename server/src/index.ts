import { Chess } from "chess.js";
import { applyOnlineMove } from "./move-validation";
interface Env {
  CHESS_ROOMS: DurableObjectNamespace;
  MATCHMAKING: DurableObjectNamespace;
  ALLOWED_ORIGIN?: string;
  SESSION_SECRET: string;
  PI_API_KEY?: string;
  PREMIUM_MONTHLY_PI?: string;
  TOURNAMENT_ENTRY_PI?: string;
  DB?: D1Database;
}

interface RoomPlayer { playerId: string; username: string; color: "w" | "b" }
interface RoomState {
  fen: string;
  moves: string[];
  players: RoomPlayer[];
  status: "waiting" | "playing" | "finished";
  drawOfferBy?: string;
  result?: string;
  rematchVotes?: string[];
  gameNumber: number;
  ratingApplied?: boolean;
  updatedAt: number;
}
type Session = { uid: string; username: string; exp: number };
type ClientMessage =
  | { type: "move"; from: string; to: string; ply: number; promotion?: "q" | "r" | "b" | "n" }
  | { type: "chat"; text: string }
  | { type: "rtc-signal"; signal: { type: "offer" | "answer" | "candidate"; sdp?: string; candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null } }
  | { type: "resign" } | { type: "draw-offer" } | { type: "draw-accept" } | { type: "rematch" };

const json = (data: unknown, status = 200, headers?: HeadersInit) => {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("content-type", "application/json; charset=utf-8");
  responseHeaders.set("Cache-Control", "no-store, private");
  responseHeaders.set("Pragma", "no-cache");
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  responseHeaders.set("Referrer-Policy", "no-referrer");
  responseHeaders.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  responseHeaders.set("Strict-Transport-Security", "max-age=31536000");
  responseHeaders.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
};

function base64url(input: string | ArrayBuffer): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function decodeBase64url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
async function signingKey(secret: string, usages: ("sign" | "verify")[]) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, usages);
}
async function issueSession(user: { uid: string; username: string }, secret: string): Promise<string> {
  const payload = base64url(JSON.stringify({ uid: user.uid, username: user.username, exp: Math.floor(Date.now() / 1000) + 3600 }));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret, ["sign"]), new TextEncoder().encode(payload));
  return payload + "." + base64url(signature);
}
async function verifySession(token: string | null, secret: string): Promise<Session | null> {
  if (!token || token.length > 4096) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  try {
    const valid = await crypto.subtle.verify("HMAC", await signingKey(secret, ["verify"]), decodeBase64url(signature), new TextEncoder().encode(payload));
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(decodeBase64url(payload))) as Session;
    if (typeof session.uid !== "string" || session.uid.length === 0 || session.uid.length > 256 ||
        typeof session.username !== "string" || session.username.length === 0 || session.username.length > 64 ||
        !Number.isInteger(session.exp) || session.exp <= Math.floor(Date.now() / 1000)) return null;
    return session;
  } catch { return null; }
}
function corsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  });
  const origin = request.headers.get("Origin");
  const allowed = env.ALLOWED_ORIGIN;
  if (origin && allowed && origin === allowed) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}
function bearer(request: Request): string | null {
  const value = request.headers.get("Authorization");
  return value?.startsWith("Bearer ") ? value.slice(7).trim() : null;
}
function withCors(response: Response, headers: Headers): Response {
  const merged = new Headers(response.headers);
  headers.forEach((value, key) => merged.set(key, value));
  return new Response(response.body, { status: response.status, headers: merged });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = corsHeaders(request, env);
    const url = new URL(request.url);

    // Public, non-sensitive health endpoint for deployment verification.
    // It intentionally runs before app security configuration checks so an
    // operator can diagnose missing secrets/origin settings safely.
    if (request.method === "GET" && (url.pathname === "/health" || url.pathname === "/")) {
      return json({
        service: "pi-chess-world-api",
        status: "online",
        checks: {
          databaseBinding: Boolean(env.DB),
          chessRoomsBinding: Boolean(env.CHESS_ROOMS),
          matchmakingBinding: Boolean(env.MATCHMAKING),
          allowedOriginConfigured: Boolean(env.ALLOWED_ORIGIN),
          sessionSecretConfigured: Boolean(env.SESSION_SECRET && env.SESSION_SECRET.length >= 32)
        }
      }, 200, headers);
    }

    const origin = request.headers.get("Origin");
    if (!env.ALLOWED_ORIGIN) return json({ error: "ALLOWED_ORIGIN is not configured" }, 503, headers);
    if (origin && origin !== env.ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403, headers);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) return json({ error: "Server session secret is not configured" }, 503, headers);


    if (request.method === "POST" && url.pathname === "/api/auth/pi") {
      const declaredLength = Number(request.headers.get("Content-Length") || 0);
      if (declaredLength > 8192) return json({ error: "Request too large" }, 413, headers);
      let rawBody: string;
      try { rawBody = await request.text(); } catch { return json({ error: "Invalid request body" }, 400, headers); }
      if (new TextEncoder().encode(rawBody).byteLength > 8192) return json({ error: "Request too large" }, 413, headers);
      let body: { accessToken?: string };
      try { body = JSON.parse(rawBody) as { accessToken?: string }; } catch { return json({ error: "Invalid JSON" }, 400, headers); }
      if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.accessToken !== "string" || !body.accessToken || body.accessToken.length > 4096) {
        return json({ error: "Pi access token required" }, 400, headers);
      }
      // Exchange the Pi SDK access token with App Studio. The browser's uid and
      // username are deliberately ignored; only App Studio's verified identity is trusted.
      const appStudioResponse = await fetch("https://backend.appstudio-u7cm9zhmha0ruwv8.piappengine.com/pi/auth/v1/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ accessToken: body.accessToken }),
        signal: AbortSignal.timeout(10000)
      }).catch(() => null);
      if (!appStudioResponse) return json({ error: "تعذر الوصول إلى خدمة التحقق من App Studio. حاول مجدداً." }, 502, headers);
      if (appStudioResponse.status === 400 || appStudioResponse.status === 401 || appStudioResponse.status === 403) {
        return json({ error: "رفض App Studio رمز Pi. افتح التطبيق داخل Pi Browser ووافق على تسجيل الدخول من جديد." }, 401, headers);
      }
      if (!appStudioResponse.ok) {
        return json({ error: "تعذر التحقق عبر App Studio حالياً (HTTP " + appStudioResponse.status + ")." }, 502, headers);
      }
      let appStudioData: { sessionToken?: string; user?: { uid?: string; username?: string } };
      try { appStudioData = await appStudioResponse.json() as typeof appStudioData; }
      catch { return json({ error: "استجابة هوية غير صالحة من App Studio." }, 502, headers); }
      const verifiedUser = appStudioData && typeof appStudioData === "object" ? appStudioData.user : null;
      if (typeof appStudioData?.sessionToken !== "string" || appStudioData.sessionToken.length === 0 ||
          !verifiedUser ||
          typeof verifiedUser.uid !== "string" || verifiedUser.uid.trim().length === 0 || verifiedUser.uid.length > 256 ||
          typeof verifiedUser.username !== "string" || verifiedUser.username.trim().length === 0 || verifiedUser.username.length > 64) {
        return json({ error: "لم يُرجع App Studio جلسة وهوية مستخدم صالحة." }, 502, headers);
      }
      const trustedUser = { uid: verifiedUser.uid.trim(), username: verifiedUser.username.trim() };
      if (env.DB) {
        await env.DB.prepare(`INSERT INTO players (uid, username) VALUES (?, ?)
          ON CONFLICT(uid) DO UPDATE SET username = excluded.username, updated_at = CURRENT_TIMESTAMP`)
          .bind(trustedUser.uid, trustedUser.username).run();
      }
      const sessionToken = await issueSession(trustedUser, env.SESSION_SECRET);
      return json({ user: trustedUser, sessionToken, expiresIn: 3600 }, 200, headers);
    }

    if (request.method === "GET" && url.pathname === "/api/me") {
      const session = await verifySession(bearer(request), env.SESSION_SECRET);

      return session ? json({ uid: session.uid, username: session.username, expiresAt: session.exp }, 200, headers) : json({ error: "Unauthorized" }, 401, headers);
    }

    const session = await verifySession(bearer(request), env.SESSION_SECRET);

    // Pi payments are verified server-side. Prices are configured as Worker secrets/vars;
    // no client-provided amount is ever trusted.
    if (url.pathname === "/api/payments/approve" && request.method === "POST") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      if (!env.PI_API_KEY || !env.DB) return json({ error: "Pi payments are not configured on the server" }, 503, headers);
      let body: { paymentId?: string; product?: string; tournamentId?: string };
      try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON" }, 400, headers); }
      const paymentId = typeof body.paymentId === "string" ? body.paymentId.trim() : "";
      const product = body.product;
      if (!paymentId || paymentId.length > 128 || (product !== "premium_monthly" && product !== "tournament_entry")) {
        return json({ error: "Invalid payment details" }, 400, headers);
      }
      if (product === "tournament_entry" && (typeof body.tournamentId !== "string" || !/^[A-Z0-9]{12}$/i.test(body.tournamentId))) {
        return json({ error: "A valid tournament ID is required" }, 400, headers);
      }
      const configuredPrice = product === "premium_monthly" ? Number(env.PREMIUM_MONTHLY_PI) : Number(env.TOURNAMENT_ENTRY_PI);
      if (!Number.isFinite(configuredPrice) || configuredPrice <= 0) return json({ error: "This Pi price has not been configured yet" }, 503, headers);
      const piHeaders = { Authorization: "Key " + env.PI_API_KEY, "Content-Type": "application/json" };
      const lookup = await fetch("https://api.minepi.com/v2/payments/" + encodeURIComponent(paymentId), { headers: piHeaders, signal: AbortSignal.timeout(10000) }).catch(() => null);
      if (!lookup) return json({ error: "Pi payment service unavailable" }, 502, headers);
      if (!lookup.ok) return json({ error: "Pi payment could not be verified" }, 400, headers);
      const payment = await lookup.json() as { identifier?: string; amount?: number; user_uid?: string; metadata?: { product?: string; uid?: string; tournamentId?: string }; status?: { developer_approved?: boolean; developer_completed?: boolean; cancelled?: boolean } };
      if (payment.user_uid !== session.uid || payment.metadata?.uid !== session.uid ||
          payment.metadata?.product !== product || (product === "tournament_entry" && payment.metadata?.tournamentId !== body.tournamentId) ||
          Number(payment.amount) !== configuredPrice || payment.status?.cancelled || payment.status?.developer_completed) {
        return json({ error: "Payment does not match the signed-in Pi user or expected purchase" }, 400, headers);
      }
      await env.DB.prepare(`INSERT INTO pi_payments (payment_id, uid, product, tournament_id, amount, status)
        VALUES (?, ?, ?, ?, ?, 'pending') ON CONFLICT(payment_id) DO NOTHING`)
        .bind(paymentId, session.uid, product, product === "tournament_entry" ? body.tournamentId!.toUpperCase() : null, configuredPrice).run();
      if (!payment.status?.developer_approved) {
        const approval = await fetch("https://api.minepi.com/v2/payments/" + encodeURIComponent(paymentId) + "/approve", {
          method: "POST", headers: piHeaders, signal: AbortSignal.timeout(10000)
        }).catch(() => null);
        if (!approval || !approval.ok) return json({ error: "Pi server approval failed" }, 502, headers);
      }
      return json({ approved: true, paymentId }, 200, headers);
    }

    if (url.pathname === "/api/payments/complete" && request.method === "POST") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      if (!env.PI_API_KEY || !env.DB) return json({ error: "Pi payments are not configured on the server" }, 503, headers);
      let body: { paymentId?: string; txid?: string };
      try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON" }, 400, headers); }
      const paymentId = typeof body.paymentId === "string" ? body.paymentId.trim() : "";
      const txid = typeof body.txid === "string" ? body.txid.trim() : "";
      if (!paymentId || paymentId.length > 128 || !txid || txid.length > 256) return json({ error: "Payment ID and transaction ID are required" }, 400, headers);
      const record = await env.DB.prepare("SELECT uid, product, tournament_id, amount, status FROM pi_payments WHERE payment_id = ?").bind(paymentId).first<{ uid: string; product: string; tournament_id: string | null; amount: number; status: string }>();
      if (!record || record.uid !== session.uid) return json({ error: "Payment not found for this Pi user" }, 404, headers);
      if (record.status === "completed") return json({ completed: true, alreadyCompleted: true }, 200, headers);
      const piHeaders = { Authorization: "Key " + env.PI_API_KEY, "Content-Type": "application/json" };
      const lookup = await fetch("https://api.minepi.com/v2/payments/" + encodeURIComponent(paymentId), { headers: piHeaders, signal: AbortSignal.timeout(10000) }).catch(() => null);
      if (!lookup || !lookup.ok) return json({ error: "Pi payment could not be verified" }, 502, headers);
      const payment = await lookup.json() as { amount?: number; user_uid?: string; transaction?: { txid?: string }; status?: { developer_approved?: boolean; transaction_verified?: boolean; developer_completed?: boolean; cancelled?: boolean } };
      if (payment.user_uid !== session.uid || Number(payment.amount) !== record.amount || payment.status?.cancelled ||
          !payment.status?.developer_approved || !payment.status?.transaction_verified ||
          payment.transaction?.txid !== txid) return json({ error: "Pi transaction verification failed" }, 400, headers);
      if (!payment.status?.developer_completed) {
        const completion = await fetch("https://api.minepi.com/v2/payments/" + encodeURIComponent(paymentId) + "/complete", {
          method: "POST", headers: piHeaders, body: JSON.stringify({ txid }), signal: AbortSignal.timeout(10000)
        }).catch(() => null);
        if (!completion || !completion.ok) return json({ error: "Pi payment completion failed" }, 502, headers);
      }
      if (record.product === "premium_monthly") {
        await env.DB.prepare(`INSERT INTO premium_memberships (uid, expires_at, last_payment_id)
          VALUES (?, datetime('now', '+1 month'), ?)
          ON CONFLICT(uid) DO UPDATE SET expires_at = datetime(
            CASE WHEN premium_memberships.expires_at > CURRENT_TIMESTAMP THEN premium_memberships.expires_at ELSE CURRENT_TIMESTAMP END,
            '+1 month'), last_payment_id = excluded.last_payment_id`).bind(session.uid, paymentId).run();
      } else if (record.product === "tournament_entry" && record.tournament_id) {
        const joined = await env.DB.prepare(`INSERT INTO tournament_entries (tournament_id, uid, payment_id, paid_amount)
          SELECT t.id, ?, ?, ? FROM tournaments t WHERE t.id = ? AND t.status = 'open'
          AND (SELECT COUNT(*) FROM tournament_entries WHERE tournament_id = t.id) < t.max_players
          ON CONFLICT(tournament_id, uid) DO NOTHING`)
          .bind(session.uid, paymentId, record.amount, record.tournament_id).run();
        if (!joined.meta.changes) return json({ error: "Payment completed, but tournament entry could not be created; contact support with payment ID" }, 409, headers);
      }
      await env.DB.prepare("UPDATE pi_payments SET status = 'completed', txid = ?, completed_at = CURRENT_TIMESTAMP WHERE payment_id = ?").bind(txid, paymentId).run();
      return json({ completed: true, product: record.product }, 200, headers);
    }

    if (request.method === "GET" && url.pathname === "/api/membership") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      if (!env.DB) return json({ error: "Global database is not configured" }, 503, headers);
      const membership = await env.DB.prepare("SELECT expires_at, expires_at > CURRENT_TIMESTAMP AS active FROM premium_memberships WHERE uid = ?").bind(session.uid).first();
      return json({ membership: membership || { active: false, expires_at: null } }, 200, headers);
    }

    if (url.pathname === "/api/leaderboard" && request.method === "GET") {
      if (!env.DB) return json({ error: "Global database is not configured" }, 503, headers);
      const rawLimit = Number(url.searchParams.get("limit") || 20);
      const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 20;
      const result = await env.DB.prepare(`SELECT username, rating, games_played, wins, draws, losses
        FROM players ORDER BY rating DESC, wins DESC, games_played DESC LIMIT ?`).bind(limit).all();
      return json({ players: result.results }, 200, headers);
    }

    if (url.pathname === "/api/profile" && request.method === "GET") {
      if (!session) return json({ error: "Unauthorized" }, 401, headers);
      if (!env.DB) return json({ error: "Global database is not configured" }, 503, headers);
      const profile = await env.DB.prepare(`SELECT username, rating, games_played, wins, draws, losses, created_at
        FROM players WHERE uid = ?`).bind(session.uid).first();
      return profile ? json({ profile }, 200, headers) : json({ error: "Profile not found" }, 404, headers);
    }

    if (url.pathname === "/api/games" && request.method === "GET") {
      if (!session) return json({ error: "Unauthorized" }, 401, headers);
      if (!env.DB) return json({ error: "Global database is not configured" }, 503, headers);
      const rawLimit = Number(url.searchParams.get("limit") || 10);
      const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 10;
      const result = await env.DB.prepare(`SELECT g.id,
        CASE WHEN g.white_uid = ? THEN black.username ELSE white.username END AS opponent,
        CASE WHEN g.result = 'draw' THEN 'draw'
          WHEN (g.result = 'white-wins' AND g.white_uid = ?) OR (g.result = 'black-wins' AND g.black_uid = ?) THEN 'win'
          ELSE 'loss' END AS outcome,
        CASE WHEN g.white_uid = ? THEN 'white' ELSE 'black' END AS color,
        g.created_at, COALESCE(re.delta, 0) AS rating_delta
        FROM games g
        JOIN players white ON white.uid = g.white_uid
        JOIN players black ON black.uid = g.black_uid
        LEFT JOIN rating_events re ON re.game_id = g.id AND re.uid = ?
        WHERE g.white_uid = ? OR g.black_uid = ?
        ORDER BY g.created_at DESC LIMIT ?`)
        .bind(session.uid, session.uid, session.uid, session.uid, session.uid, session.uid, session.uid, limit).all();
      return json({ games: result.results }, 200, headers);
    }

    if (url.pathname === "/api/tournaments" && request.method === "GET") {
      if (!env.DB) return json({ error: "Global database is not configured" }, 503, headers);
      const result = await env.DB.prepare(`SELECT t.id, t.name, t.status, t.starts_at, t.max_players, t.created_at,
        p.username AS organizer, COUNT(e.uid) AS entrants
        FROM tournaments t JOIN players p ON p.uid = t.created_by
        LEFT JOIN tournament_entries e ON e.tournament_id = t.id
        GROUP BY t.id ORDER BY CASE t.status WHEN 'open' THEN 0 ELSE 1 END, t.created_at DESC LIMIT 50`).all();
      return json({ tournaments: result.results }, 200, headers);
    }

    if (url.pathname === "/api/tournaments" && request.method === "POST") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      if (!env.DB) return json({ error: "Global database is not configured" }, 503, headers);
      let body: { name?: string; maxPlayers?: number; startsAt?: string | null };
      const declaredLength = Number(request.headers.get("Content-Length") || 0);
      if (declaredLength > 4096) return json({ error: "Request too large" }, 413, headers);
      let rawBody: string;
      try { rawBody = await request.text(); } catch { return json({ error: "Invalid request body" }, 400, headers); }
      if (new TextEncoder().encode(rawBody).byteLength > 4096) return json({ error: "Request too large" }, 413, headers);
      try { body = JSON.parse(rawBody) as typeof body; } catch { return json({ error: "Invalid JSON" }, 400, headers); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid request body" }, 400, headers);
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const maxPlayers = Number(body.maxPlayers ?? 32);
      if (name.length < 3 || name.length > 60 || !Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 256) {
        return json({ error: "Tournament name or capacity is invalid" }, 400, headers);
      }
      const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
      if (body.startsAt !== undefined && body.startsAt !== null && (typeof body.startsAt !== "string" || !Number.isFinite(Date.parse(body.startsAt)))) return json({ error: "Invalid tournament start date" }, 400, headers);
      const startsAt = body.startsAt ? new Date(body.startsAt).toISOString() : null;
      await env.DB.prepare("INSERT INTO tournaments (id, name, max_players, starts_at, created_by) VALUES (?, ?, ?, ?, ?)")
        .bind(id, name, maxPlayers, startsAt, session.uid).run();
      return json({ id, name, maxPlayers, status: "open" }, 201, headers);
    }

    const tournamentJoin = url.pathname.match(/^\/api\/tournaments\/([A-Z0-9]{12})\/join$/i);
    if (tournamentJoin && request.method === "POST") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      if (!env.DB) return json({ error: "Global database is not configured" }, 503, headers);
      const joined = await env.DB.prepare(`INSERT INTO tournament_entries (tournament_id, uid)
        SELECT t.id, ? FROM tournaments t
        WHERE t.id = ? AND t.status = 'open'
          AND (SELECT COUNT(*) FROM tournament_entries WHERE tournament_id = t.id) < t.max_players
        ON CONFLICT(tournament_id, uid) DO NOTHING`).bind(session.uid, tournamentJoin[1].toUpperCase()).run();
      if (!joined.meta.changes) return json({ error: "Tournament is full, closed, or you already joined" }, 409, headers);
      return json({ joined: true }, 201, headers);
    }

    if (url.pathname === "/api/matchmaking/join" && request.method === "POST") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      if (!env.DB) return json({ error: "Global database is not configured" }, 503, headers);
      const profile = await env.DB.prepare("SELECT rating FROM players WHERE uid = ?").bind(session.uid).first<{ rating: number }>();
      const hub = env.MATCHMAKING.get(env.MATCHMAKING.idFromName("global"));
      const response = await hub.fetch("https://matchmaking.internal/join", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ uid: session.uid, username: session.username, rating: profile?.rating ?? 1200 })
      });
      return withCors(response, headers);
    }
    if (url.pathname === "/api/matchmaking/status" && request.method === "GET") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      const hub = env.MATCHMAKING.get(env.MATCHMAKING.idFromName("global"));
      const response = await hub.fetch("https://matchmaking.internal/status?uid=" + encodeURIComponent(session.uid));
      return withCors(response, headers);
    }
    if (url.pathname === "/api/matchmaking/leave" && request.method === "POST") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      const hub = env.MATCHMAKING.get(env.MATCHMAKING.idFromName("global"));
      const response = await hub.fetch("https://matchmaking.internal/leave?uid=" + encodeURIComponent(session.uid), { method: "POST" });
      return withCors(response, headers);
    }

    if (request.method === "POST" && url.pathname === "/api/rooms") {
      if (!session) return json({ error: "Pi sign-in required" }, 401, headers);
      const roomId = crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
      const room = env.CHESS_ROOMS.get(env.CHESS_ROOMS.idFromName(roomId));
      const response = await room.fetch("https://room.internal/create", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId: session.uid, username: session.username })
      });
      if (!response.ok) return json({ error: "Could not create room" }, 500, headers);
      return json({ roomId }, 201, headers);
    }

    const match = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{12})$/i);
    if (match && request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      const token = url.searchParams.get("session");
      const wsSession = await verifySession(token, env.SESSION_SECRET);
      if (!wsSession) return json({ error: "Valid Pi session required" }, 401, headers);
      const room = env.CHESS_ROOMS.get(env.CHESS_ROOMS.idFromName(match[1].toUpperCase()));
      const internal = new Request("https://room.internal/join?playerId=" + encodeURIComponent(wsSession.uid) + "&username=" + encodeURIComponent(wsSession.username), {
        method: "GET",
        headers: request.headers
      });
      return room.fetch(internal);
    }
    if (match && request.method === "GET") {
      const room = env.CHESS_ROOMS.get(env.CHESS_ROOMS.idFromName(match[1].toUpperCase()));
      const response = await room.fetch("https://room.internal/status");
      return new Response(response.body, { status: response.status, headers: new Headers([...response.headers, ...headers]) });
    }
    return json({ error: "Not found" }, 404, headers);
  }
};

export class ChessRoom {
  private env: Env;
  private chatRate = new Map<string, number[]>();
  private rtcRate = new Map<string, number[]>();
  private lock: Promise<void> = Promise.resolve();
  constructor(private ctx: DurableObjectState, env: Env) { this.env = env; }

  private async serialized<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.lock;
    let release!: () => void;
    this.lock = new Promise<void>(resolve => { release = resolve; });
    await previous;
    try { return await operation(); } finally { release(); }
  }

  fetch(request: Request): Promise<Response> {
    return this.serialized(() => this.handleFetch(request));
  }

  private async handleFetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/create") {
      const body = await request.json() as { playerId?: string; username?: string; players?: RoomPlayer[] };
      const initialPlayers = body.players ?? (body.playerId && body.username ? [{ playerId: body.playerId, username: body.username, color: "w" as const }] : []);
      if (initialPlayers.length < 1 || initialPlayers.length > 2 || initialPlayers.some(player => !player.playerId || !player.username)) return json({ error: "One or two valid players are required" }, 400);
      const existing = await this.ctx.storage.get<RoomState>("room");
      if (existing) return json({ error: "Room already exists" }, 409);
      const room: RoomState = { fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", moves: [], players: initialPlayers, status: initialPlayers.length === 2 ? "playing" : "waiting", gameNumber: 1, updatedAt: Date.now() };
      await this.ctx.storage.put("room", room);
      await this.scheduleExpiry();
      return json({ players: room.players.length, status: room.status });
    }
    if (url.pathname === "/status") {
      const room = await this.ctx.storage.get<RoomState>("room");
      return room ? json({ status: room.status, players: room.players.length, moves: room.moves.length }) : json({ error: "Room not found" }, 404);
    }
    if (url.pathname === "/join" && request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      const room = await this.ctx.storage.get<RoomState>("room");
      if (!room) return json({ error: "Room not found" }, 404);
      const playerId = url.searchParams.get("playerId");
      if (!playerId) return json({ error: "Player identity required" }, 400);
      let player = room.players.find(entry => entry.playerId === playerId);
      if (!player) {
        if (room.players.length >= 2 || room.status !== "waiting") return json({ error: "Room is full" }, 409);
        player = { playerId, username: url.searchParams.get("username") || "Pioneer", color: "b" };
        room.players.push(player);
        room.status = "playing";
        room.updatedAt = Date.now();
        await this.ctx.storage.put("room", room);
      }
      for (const existingSocket of this.ctx.getWebSockets()) {
        try {
          const existing = existingSocket.deserializeAttachment() as RoomPlayer | null;
          if (existing?.playerId === playerId) existingSocket.close(4001, "Reconnected");
        } catch { /* ignore stale socket attachments */ }
      }
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment({ playerId, color: player.color });
      pair[1].send(JSON.stringify(this.statePayload(room, player.color)));
      const chatHistory = await this.ctx.storage.get<{ username: string; text: string; sentAt: number }[]>("chat-history") ?? [];
      pair[1].send(JSON.stringify({ type: "chat-history", messages: chatHistory.slice(-80) }));
      this.broadcast({ type: "player-count", count: room.players.length });
      await this.scheduleExpiry();
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    return json({ error: "Not found" }, 404);
  }
  webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    return this.serialized(() => this.handleWebSocketMessage(socket, raw));
  }

  private async handleWebSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const attachment = socket.deserializeAttachment() as RoomPlayer | null;
    if (!attachment) return;
    const rawText = typeof raw === "string" ? raw : new TextDecoder().decode(raw);
    if (new TextEncoder().encode(rawText).byteLength > 20000) { socket.close(1009, "Message too large"); return; }
    let message: ClientMessage;
    try { message = JSON.parse(rawText) as ClientMessage; }
    catch { socket.send(JSON.stringify({ type: "error", message: "Invalid message" })); return; }
    if (!message || typeof message !== "object" || typeof message.type !== "string") return;
    const room = await this.ctx.storage.get<RoomState>("room");
    if (!room) return;
    const player = room.players.find(entry => entry.playerId === attachment.playerId);
    if (!player) return;
    if (message.type === "chat") {
      const text = typeof message.text === "string" ? message.text.trim() : "";
      if (!text || text.length > 500) { socket.send(JSON.stringify({ type: "error", message: "رسالة الدردشة يجب أن تكون بين حرف واحد و500 حرف." })); return; }
      const now = Date.now();
      const recent = (this.chatRate.get(player.playerId) || []).filter(timestamp => now - timestamp < 10000);
      if (recent.length >= 8) { socket.send(JSON.stringify({ type: "error", message: "أرسلت رسائل كثيرة. انتظر قليلاً." })); return; }
      recent.push(now);
      this.chatRate.set(player.playerId, recent);
      const chatEntry = { username: player.username, text, sentAt: now };
      const chatHistory = await this.ctx.storage.get<typeof chatEntry[]>("chat-history") ?? [];
      chatHistory.push(chatEntry);
      await this.ctx.storage.put("chat-history", chatHistory.slice(-80));
      this.broadcastExcept(socket, { type: "chat", ...chatEntry });
      return;
    }
    if (message.type === "rtc-signal") {
      const signal = message.signal;
      if (!signal || typeof signal !== "object" || !["offer", "answer", "candidate"].includes(signal.type)) return;
      if (signal.type !== "candidate" && (typeof signal.sdp !== "string" || signal.sdp.length === 0 || signal.sdp.length > 16000)) return;
      if (signal.type === "candidate") {
        // An empty ICE candidate is the valid end-of-candidates marker.
        if (typeof signal.candidate !== "string" || signal.candidate.length > 4000) return;
        if (signal.sdpMid !== undefined && signal.sdpMid !== null && (typeof signal.sdpMid !== "string" || signal.sdpMid.length > 256)) return;
        if (signal.sdpMLineIndex !== undefined && signal.sdpMLineIndex !== null && (!Number.isInteger(signal.sdpMLineIndex) || signal.sdpMLineIndex < 0 || signal.sdpMLineIndex > 255)) return;
      }
      const now = Date.now();
      const recent = (this.rtcRate.get(player.playerId) || []).filter(timestamp => now - timestamp < 10000);
      if (recent.length >= 60) {
        socket.send(JSON.stringify({ type: "error", message: "إشارات الاتصال الصوتي كثيرة جداً. حاول مجدداً بعد قليل." }));
        return;
      }
      recent.push(now);
      this.rtcRate.set(player.playerId, recent);
      const opponent = room.players.find(entry => entry.playerId !== player.playerId);
      if (opponent) this.broadcastToPlayer(opponent.playerId, { type: "rtc-signal", signal });
      return;
    }
    if (room.status === "finished" && message.type !== "rematch") return;
    if (message.type === "move") {
      if (room.status !== "playing") return;
      const game = new Chess(room.fen);
      // Room messages are serialized; ply validation also rejects delayed/replayed moves.
      const validation = applyOnlineMove(game, player.color, message, room.moves.length);
      if (!validation.ok) {
        const errorMessage = validation.reason === "stale-position"
          ? "تغيرت حالة المباراة؛ تمت مزامنة الرقعة، حاول مجدداً."
          : validation.reason === "wrong-turn" ? "ليس دورك في هذه اللحظة."
          : validation.reason === "invalid-square" ? "مربع غير صالح."
          : "هذه النقلة غير قانونية.";
        socket.send(JSON.stringify({ type: "error", message: errorMessage, currentPly: room.moves.length }));
        if (validation.reason === "stale-position") socket.send(JSON.stringify(this.statePayload(room, player.color)));
        return;
      }
      room.fen = game.fen(); room.moves.push(validation.move.san);
      if (game.isGameOver()) {
        room.status = "finished";
        room.result = game.isCheckmate() ? (game.turn() === "w" ? "black-wins" : "white-wins") : "draw";
      }
      room.drawOfferBy = undefined;
    } else if (message.type === "resign") {
      if (room.status !== "playing") return;
      room.status = "finished"; room.result = player.color === "w" ? "black-wins" : "white-wins";
    } else if (message.type === "draw-offer") {
      if (room.status !== "playing") return;
      room.drawOfferBy = player.playerId;
    } else if (message.type === "draw-accept") {
      if (room.status !== "playing" || !room.drawOfferBy || room.drawOfferBy === player.playerId) {
        socket.send(JSON.stringify({ type: "error", message: "No opponent draw offer" })); return;
      }
      room.status = "finished"; room.result = "draw";
    } else if (message.type === "rematch") {
      if (room.status !== "finished") {
        socket.send(JSON.stringify({ type: "error", message: "Finish the current game before requesting a rematch" }));
        return;
      }
      room.rematchVotes ??= [];
      if (!room.rematchVotes.includes(player.playerId)) room.rematchVotes.push(player.playerId);
      if (room.players.length === 2 && room.rematchVotes.length === 2) {
        room.fen = new Chess().fen(); room.moves = []; room.status = "playing";
        room.gameNumber = (room.gameNumber || 1) + 1;
        room.ratingApplied = false;
        room.result = undefined; room.drawOfferBy = undefined; room.rematchVotes = [];
      }
    } else { socket.send(JSON.stringify({ type: "error", message: "Unsupported action" })); return; }
    let retryRating = false;
    if (room.status === "finished" && !room.ratingApplied && this.env.DB) {
      try { await this.applyRatings(room); room.ratingApplied = true; }
      catch { retryRating = true; }
    }
    room.updatedAt = Date.now();
    await this.ctx.storage.put("room", room);
    if (retryRating) await this.ctx.storage.setAlarm(Date.now() + 60000);
    else await this.scheduleExpiry();
    this.broadcast(this.statePayload(room));
  }
  webSocketClose(socket: WebSocket, code: number, reason: string): void {
    // Replacing an old socket during a legitimate reconnect must not look like
    // the player left the room. The new socket receives the authoritative state.
    if (code === 4001 || reason === "Reconnected") return;
    const attachment = socket.deserializeAttachment() as RoomPlayer | null;
    if (!attachment) return;
    const playerStillConnected = this.ctx.getWebSockets().some((candidate) => {
      try {
        const current = candidate.deserializeAttachment() as RoomPlayer | null;
        return current?.playerId === attachment.playerId;
      } catch { return false; }
    });
    if (!playerStillConnected) this.broadcast({ type: "player-disconnected" });
  }

  webSocketError(socket: WebSocket): void {
    const attachment = socket.deserializeAttachment() as RoomPlayer | null;
    if (!attachment) return;
    const playerStillConnected = this.ctx.getWebSockets().some((candidate) => {
      try {
        const current = candidate.deserializeAttachment() as RoomPlayer | null;
        return current?.playerId === attachment.playerId;
      } catch { return false; }
    });
    if (!playerStillConnected) this.broadcast({ type: "player-disconnected" });
  }
  alarm(): Promise<void> {
    return this.serialized(() => this.handleAlarm());
  }

  private async handleAlarm(): Promise<void> {
    const room = await this.ctx.storage.get<RoomState>("room");
    if (room?.status === "finished" && !room.ratingApplied && this.env.DB) {
      try {
        await this.applyRatings(room);
        room.ratingApplied = true;
        await this.ctx.storage.put("room", room);
      } catch {
        await this.ctx.storage.setAlarm(Date.now() + 60000);
        return;
      }
    }
    if (room && Date.now() - room.updatedAt >= 86400000) await this.ctx.storage.deleteAll();
    else if (room) await this.scheduleExpiry();
  }
  private statePayload(room: RoomState, you?: "w" | "b") {
    return { type: "state", fen: room.fen, moves: room.moves, status: room.status, players: room.players.length,
      playerNames: room.players.map(player => player.username || "Pioneer"), result: room.result,
      drawOffered: Boolean(room.drawOfferBy), ...(you ? { you } : {}) };
  }
  private async applyRatings(room: RoomState): Promise<void> {
    if (!this.env.DB || room.players.length !== 2 || !room.result) return;
    const [white, black] = room.players;
    const [whiteRecord, blackRecord] = await Promise.all([
      this.env.DB.prepare("SELECT rating FROM players WHERE uid = ?").bind(white.playerId).first<{ rating: number }>(),
      this.env.DB.prepare("SELECT rating FROM players WHERE uid = ?").bind(black.playerId).first<{ rating: number }>()
    ]);
    if (!whiteRecord || !blackRecord) throw new Error("Player profile missing");
    const expectedWhite = 1 / (1 + Math.pow(10, (blackRecord.rating - whiteRecord.rating) / 400));
    const whiteScore = room.result === "white-wins" ? 1 : room.result === "black-wins" ? 0 : 0.5;
    const rawDelta = Math.round(32 * (whiteScore - expectedWhite));
    // Keep both ratings inside the database CHECK constraint while preserving zero-sum ELO.
    const minDelta = Math.max(100 - whiteRecord.rating, blackRecord.rating - 4000);
    const maxDelta = Math.min(4000 - whiteRecord.rating, blackRecord.rating - 100);
    const delta = Math.max(minDelta, Math.min(maxDelta, rawDelta));
    const whiteNew = whiteRecord.rating + delta;
    const blackNew = blackRecord.rating - delta;
    const gameId = this.ctx.id.toString() + "-" + (room.gameNumber || 1);
    const whiteStats = room.result === "white-wins" ? [1, 0, 0] : room.result === "draw" ? [0, 1, 0] : [0, 0, 1];
    const blackStats = room.result === "black-wins" ? [1, 0, 0] : room.result === "draw" ? [0, 1, 0] : [0, 0, 1];
    await this.env.DB.batch([
      this.env.DB.prepare("INSERT OR IGNORE INTO games (id, white_uid, black_uid, result, moves_json) VALUES (?, ?, ?, ?, ?)")
        .bind(gameId, white.playerId, black.playerId, room.result, JSON.stringify(room.moves)),
      this.env.DB.prepare("INSERT OR IGNORE INTO rating_events (id, game_id, uid, old_rating, new_rating, delta) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(gameId + ":" + white.playerId, gameId, white.playerId, whiteRecord.rating, whiteNew, delta),
      this.env.DB.prepare("INSERT OR IGNORE INTO rating_events (id, game_id, uid, old_rating, new_rating, delta) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(gameId + ":" + black.playerId, gameId, black.playerId, blackRecord.rating, blackNew, -delta),
      this.env.DB.prepare("UPDATE players SET rating = rating + ?, games_played = games_played + 1, wins = wins + ?, draws = draws + ?, losses = losses + ?, updated_at = CURRENT_TIMESTAMP WHERE uid = ? AND EXISTS (SELECT 1 FROM rating_events WHERE game_id = ? AND uid = ? AND applied = 0)")
        .bind(delta, ...whiteStats, white.playerId, gameId, white.playerId),
      this.env.DB.prepare("UPDATE players SET rating = rating - ?, games_played = games_played + 1, wins = wins + ?, draws = draws + ?, losses = losses + ?, updated_at = CURRENT_TIMESTAMP WHERE uid = ? AND EXISTS (SELECT 1 FROM rating_events WHERE game_id = ? AND uid = ? AND applied = 0)")
        .bind(delta, ...blackStats, black.playerId, gameId, black.playerId),
      this.env.DB.prepare("UPDATE rating_events SET applied = 1 WHERE game_id = ? AND applied = 0").bind(gameId)
    ]);
  }
  private broadcast(message: unknown): void {
    const payload = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) { try { socket.send(payload); } catch { /* closed */ } }
  }
  private broadcastToPlayer(playerId: string, message: unknown): void {
    const payload = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        const attachment = socket.deserializeAttachment() as RoomPlayer | null;
        if (attachment?.playerId === playerId) socket.send(payload);
      } catch { /* stale socket */ }
    }
  }
  private broadcastExcept(excluded: WebSocket, message: unknown): void {
    const payload = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === excluded) continue;
      try { socket.send(payload); } catch { /* closed */ }
    }
  }
  private async scheduleExpiry(): Promise<void> { await this.ctx.storage.setAlarm(Date.now() + 86400000); }
}

interface QueueEntry { uid: string; username: string; rating: number; queuedAt: number }
interface MatchInfo { roomId: string; color: "w" | "b"; expiresAt: number }
interface QueueState { players: QueueEntry[]; matches: Record<string, MatchInfo> }

export class MatchmakingHub {
  private lock: Promise<void> = Promise.resolve();
  constructor(private ctx: DurableObjectState, private env: Env) {}

  private async serialized<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.lock;
    let release!: () => void;
    this.lock = new Promise<void>(resolve => { release = resolve; });
    await previous;
    try { return await operation(); } finally { release(); }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/join") {
      const declaredLength = Number(request.headers.get("Content-Length") || 0);
      if (declaredLength > 4096) return json({ error: "Request too large" }, 413);
      let rawBody: string;
      try { rawBody = await request.text(); } catch { return json({ error: "Invalid request body" }, 400); }
      if (new TextEncoder().encode(rawBody).byteLength > 4096) return json({ error: "Request too large" }, 413);
      let body: { uid?: string; username?: string; rating?: number };
      try { body = JSON.parse(rawBody) as typeof body; } catch { return json({ error: "Invalid JSON" }, 400); }
      if (!body || typeof body !== "object" || Array.isArray(body) ||
          typeof body.uid !== "string" || body.uid.length === 0 || body.uid.length > 256 ||
          typeof body.username !== "string" || body.username.trim().length === 0 || body.username.length > 64 ||
          typeof body.rating !== "number" || !Number.isFinite(body.rating)) {
        return json({ error: "Invalid matchmaking profile" }, 400);
      }
      return this.serialized(() => this.join({
        uid: body.uid!, username: body.username!.trim(), rating: Math.max(100, Math.min(4000, Math.round(body.rating!))), queuedAt: Date.now()
      }));
    }
    if (request.method === "GET" && url.pathname === "/status") {
      return this.serialized(async () => {
        const uid = url.searchParams.get("uid") || "";
        const state = await this.getState();
        const match = state.matches[uid];
        if (match && match.expiresAt > Date.now()) return json({ status: "matched", roomId: match.roomId, color: match.color });
        if (state.players.some(player => player.uid === uid)) return json({ status: "waiting" });
        return json({ status: "idle" });
      });
    }
    if (request.method === "POST" && url.pathname === "/leave") {
      return this.serialized(async () => {
        const uid = url.searchParams.get("uid") || "";
        const state = await this.getState();
        state.players = state.players.filter(player => player.uid !== uid);
        await this.ctx.storage.put("queue", state);
        return json({ status: "left" });
      });
    }
    return json({ error: "Not found" }, 404);
  }

  private async getState(): Promise<QueueState> {
    return await this.ctx.storage.get<QueueState>("queue") || { players: [], matches: {} };
  }

  private async join(player: QueueEntry): Promise<Response> {
    const state = await this.getState();
    const existingMatch = state.matches[player.uid];
    if (existingMatch && existingMatch.expiresAt > Date.now()) {
      return json({ status: "matched", roomId: existingMatch.roomId, color: existingMatch.color });
    }
    if (state.players.some(entry => entry.uid === player.uid)) return json({ status: "waiting" });

    const now = Date.now();
    const opponent = state.players
      .filter(entry => entry.uid !== player.uid)
      .filter(entry => Math.abs(entry.rating - player.rating) <= Math.min(800, 150 + Math.floor((now - entry.queuedAt) / 15000) * 100))
      .sort((a, b) => Math.abs(a.rating - player.rating) - Math.abs(b.rating - player.rating) || a.queuedAt - b.queuedAt)[0];

    if (!opponent) {
      // Bound persisted queue growth even if cleanup alarms are delayed.
      if (state.players.length >= 5000) return json({ error: "Matchmaking queue is temporarily full" }, 503);
      state.players.push(player);
      await this.ctx.storage.put("queue", state);
      await this.ctx.storage.setAlarm(now + 90000);
      return json({ status: "waiting" });
    }

    const roomId = crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
    const room = this.env.CHESS_ROOMS.get(this.env.CHESS_ROOMS.idFromName(roomId));
    const created = await room.fetch("https://room.internal/create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ players: [
        { playerId: opponent.uid, username: opponent.username, color: "w" },
        { playerId: player.uid, username: player.username, color: "b" }
      ] })
    });
    if (!created.ok) return json({ error: "Could not create matched game" }, 500);

    state.players = state.players.filter(entry => entry.uid !== opponent.uid);
    const expiresAt = now + 3600000;
    state.matches[opponent.uid] = { roomId, color: "w", expiresAt };
    state.matches[player.uid] = { roomId, color: "b", expiresAt };
    await this.ctx.storage.put("queue", state);
    await this.ctx.storage.setAlarm(expiresAt);
    return json({ status: "matched", roomId, color: "b" });
  }

  async alarm(): Promise<void> {
    await this.serialized(async () => {
      const state = await this.getState();
      const now = Date.now();
      state.players = state.players.filter(player => now - player.queuedAt < 300000);
      for (const [uid, match] of Object.entries(state.matches)) {
        if (match.expiresAt <= now) delete state.matches[uid];
      }
      await this.ctx.storage.put("queue", state);
      if (state.players.length || Object.keys(state.matches).length) await this.ctx.storage.setAlarm(now + 60000);
    });
  }
}

import { createServer } from "node:http";
import { createHmac, createHash, randomBytes, timingSafeEqual, randomUUID } from "node:crypto";
import pg from "pg";
import { Chess } from "chess.js";
import { WebSocketServer, WebSocket } from "ws";
import { exchangePiAccessToken, verifiedIdentity } from "./pi-app-studio-auth.mjs";
import { verifyPiSignInToken } from "./pi-native-signin-auth.mjs";
import { calculateEloDelta } from "./elo.mjs";
import { applyRailwayOnlineMove } from "./railway-move-validation.mjs";
import { createTestnetPiClient, TESTNET_A2U_AMOUNT, TESTNET_A2U_MEMO } from "./pi-a2u.mjs";
import { createRateLimiter, createRematchConsensus } from "./request-rate-limit.mjs";

const { Pool } = pg;
const PORT = Number(process.env.PORT || 8080);
const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "";
const pool = DATABASE_URL ? new Pool({ connectionString: DATABASE_URL, ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false }, max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 }) : null;
const requestLimiter = createRateLimiter({ maxEntries: 12000 });
const rematchConsensus = createRematchConsensus({ maxRooms: 10000, ttlMs: 10 * 60 * 1000 });
function requestRatePolicy(path, method) {
  if (method === "POST" && (path === "/api/auth/pi-signin" || path === "/api/auth/pi")) return { key: "auth", limit: 10, windowMs: 60000 };
  if (path === "/api/admin/testnet/a2u") return { key: "admin-a2u", limit: 5, windowMs: 60000 };
  if (path === "/api/matchmaking/status") return { key: "matchmaking-status", limit: 90, windowMs: 60000 };
  if (path.startsWith("/api/matchmaking/")) return { key: "matchmaking", limit: 20, windowMs: 60000 };
  if (path === "/api/challenges" || path.startsWith("/api/challenges/")) return { key: "challenges", limit: 60, windowMs: 60000 };
  if (method === "POST" && /^\/api\/rooms\/[A-Z0-9]{12}\/socket-ticket$/i.test(path)) return { key: "ws-ticket", limit: 20, windowMs: 60000 };
  if (path === "/api/rooms" && method === "POST") return { key: "rooms", limit: 12, windowMs: 60000 };
  if (path === "/api/tournaments" && method === "POST") return { key: "tournaments", limit: 8, windowMs: 60000 };
  return null;
}
function requestClientKey(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").pop().trim();
  const address = forwarded || String(req.headers["x-real-ip"] || req.socket.remoteAddress || "unknown");
  return address.slice(0, 128);
}


function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return body + "." + signature;
}
function verify(token) {
  if (!token || token.length > 4096 || !SESSION_SECRET) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra) return null;
  const expected = createHmac("sha256", SESSION_SECRET).update(body).digest();
  let actual;
  try { actual = Buffer.from(signature, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const value = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!value.uid || !value.username || !Number.isInteger(value.exp) || value.exp <= Math.floor(Date.now()/1000)) return null;
    return value;
  } catch { return null; }
}
function send(res, status, data, origin) {
  const headers = { "content-type":"application/json; charset=utf-8", "cache-control":"no-store", "x-content-type-options":"nosniff", "referrer-policy":"no-referrer", "permissions-policy":"camera=(), microphone=(), geolocation=()", "strict-transport-security":"max-age=31536000", "content-security-policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'", "vary":"Origin" };
  if (origin && origin === ALLOWED_ORIGIN) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-headers"] = "Authorization,Content-Type";
    headers["access-control-allow-methods"] = "GET,POST,OPTIONS";
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
}
async function bodyJson(req) {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (Buffer.byteLength(data) > 8192) throw Object.assign(new Error("Request too large"), { status:413 });
  }
  try { return JSON.parse(data || "{}"); } catch { throw Object.assign(new Error("Invalid JSON"), { status:400 }); }
}
async function initDb() {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS players (
      uid TEXT PRIMARY KEY,
      username VARCHAR(64) NOT NULL,
      rating INTEGER NOT NULL DEFAULT 1200,
      games_played INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      draws INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS player_sessions (
      id UUID PRIMARY KEY,
      uid TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL
    );
    CREATE TABLE IF NOT EXISTS matchmaking_queue (
      uid TEXT PRIMARY KEY REFERENCES players(uid) ON DELETE CASCADE,
      queued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      room_id VARCHAR(12)
    );
    CREATE TABLE IF NOT EXISTS chess_rooms (
      id VARCHAR(12) PRIMARY KEY,
      fen TEXT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'waiting',
      result VARCHAR(20),
      moves_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      game_number INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE chess_rooms ADD COLUMN IF NOT EXISTS moves_json JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE chess_rooms ADD COLUMN IF NOT EXISTS game_number INTEGER NOT NULL DEFAULT 1;
    CREATE TABLE IF NOT EXISTS websocket_tickets (
      ticket_hash CHAR(64) PRIMARY KEY,
      room_id VARCHAR(12) NOT NULL REFERENCES chess_rooms(id) ON DELETE CASCADE,
      uid TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_websocket_tickets_expiry ON websocket_tickets(expires_at);
    CREATE TABLE IF NOT EXISTS games (
      id UUID PRIMARY KEY,
      room_id VARCHAR(12) NOT NULL REFERENCES chess_rooms(id) ON DELETE CASCADE,
      game_number INTEGER NOT NULL,
      white_uid TEXT NOT NULL REFERENCES players(uid),
      black_uid TEXT NOT NULL REFERENCES players(uid),
      result VARCHAR(20) NOT NULL CHECK (result IN ('white-wins','black-wins','draw')),
      moves_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      white_rating_delta INTEGER NOT NULL DEFAULT 0,
      black_rating_delta INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(room_id, game_number)
    );
    CREATE INDEX IF NOT EXISTS idx_games_white_uid ON games(white_uid, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_games_black_uid ON games(black_uid, created_at DESC);
    CREATE TABLE IF NOT EXISTS chess_room_players (
      room_id VARCHAR(12) NOT NULL REFERENCES chess_rooms(id) ON DELETE CASCADE,
      uid TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
      color CHAR(1) NOT NULL CHECK (color IN ('w','b')),
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(room_id,uid),
      UNIQUE(room_id,color)
    );
    CREATE TABLE IF NOT EXISTS tournaments (
      id VARCHAR(12) PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'open',
      starts_at TIMESTAMPTZ,
      max_players INTEGER NOT NULL CHECK (max_players BETWEEN 2 AND 256),
      organizer_uid TEXT NOT NULL REFERENCES players(uid),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pi_a2u_test_payouts (
      id UUID PRIMARY KEY,
      recipient_uid TEXT NOT NULL UNIQUE REFERENCES players(uid),
      payment_id TEXT UNIQUE,
      txid TEXT UNIQUE,
      amount NUMERIC(12,8) NOT NULL CHECK (amount > 0),
      status VARCHAR(32) NOT NULL,
      error_message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS chess_challenges (
      id VARCHAR(12) PRIMARY KEY,
      challenger_uid TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
      challenged_uid TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
      room_id VARCHAR(12) NOT NULL UNIQUE REFERENCES chess_rooms(id) ON DELETE CASCADE,
      status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','expired')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '24 hours',
      responded_at TIMESTAMPTZ,
      CHECK (challenger_uid <> challenged_uid)
    );
    CREATE INDEX IF NOT EXISTS idx_challenges_inbox ON chess_challenges(challenged_uid,status,created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_challenges_outbox ON chess_challenges(challenger_uid,status,created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_challenges_unique_pending ON chess_challenges(challenger_uid,challenged_uid) WHERE status='pending';
    CREATE TABLE IF NOT EXISTS tournament_players (
      tournament_id VARCHAR(12) NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      uid TEXT NOT NULL REFERENCES players(uid) ON DELETE CASCADE,
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (tournament_id, uid)
    );
  `);
}
const server = createServer(async (req,res) => {
  const origin = req.headers.origin || "";
  const url = new URL(req.url || "/", "http://localhost");
  if (req.method === "OPTIONS") return send(res, 204, {}, origin);
  if (origin && ALLOWED_ORIGIN && origin !== ALLOWED_ORIGIN) return send(res, 403, {error:"Origin not allowed"}, "");
  const ratePolicy = requestRatePolicy(url.pathname, req.method || "GET");
  if (ratePolicy) {
    const rate = requestLimiter.consume(ratePolicy.key + ":" + requestClientKey(req), ratePolicy.limit, ratePolicy.windowMs);
    if (!rate.allowed) {
      res.setHeader("Retry-After", String(rate.retryAfterSeconds));
      return send(res, 429, { error: "طلبات كثيرة خلال وقت قصير. انتظر قليلاً ثم أعد المحاولة." }, origin);
    }
  }
  try {
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      let database = false;
      if (pool) { try { await pool.query("SELECT 1"); database = true; } catch {} }
      return send(res, database && SESSION_SECRET?.length >= 32 ? 200 : 503, {
        service:"pi-chess-railway-api", status: database && SESSION_SECRET?.length >= 32 ? "online":"degraded",
        checks:{database,sessionSecret:Boolean(SESSION_SECRET && SESSION_SECRET.length >= 32),runtime:"node"}
      }, origin);
    }
    if (!pool) return send(res,503,{error:"DATABASE_URL is not configured"},origin);
    if (!SESSION_SECRET || SESSION_SECRET.length < 32) return send(res,503,{error:"SESSION_SECRET must contain at least 32 characters"},origin);

    if ((req.method === "POST" || req.method === "GET") && url.pathname === "/api/admin/testnet/a2u") {
      const configuredAdminToken = process.env.PI_A2U_ADMIN_TOKEN || "";
      const suppliedAdminToken = String(req.headers["x-pi-a2u-admin-token"] || "");
      const expectedToken = Buffer.from(configuredAdminToken);
      const actualToken = Buffer.from(suppliedAdminToken);
      if (expectedToken.length < 32 || actualToken.length !== expectedToken.length ||
          !timingSafeEqual(actualToken, expectedToken)) {
        return send(res, 401, { error: "Unauthorized" }, origin);
      }
      if (process.env.PI_A2U_NETWORK !== "testnet") {
        return send(res, 503, { error: "Testnet A2U is not enabled on this server." }, origin);
      }
      if (req.method === "GET") {
        const recipients = await pool.query(
          `SELECT p.uid,p.username,COALESCE(a.status,'not_paid') AS payout_status
           FROM players p LEFT JOIN pi_a2u_test_payouts a ON a.recipient_uid=p.uid
           ORDER BY p.created_at ASC LIMIT 100`
        );
        const totals = await pool.query(
          "SELECT COUNT(*) FILTER (WHERE status='completed')::int AS completed, COUNT(*)::int AS reserved FROM pi_a2u_test_payouts"
        );
        return send(res, 200, { recipients: recipients.rows, completedRecipients: totals.rows[0].completed, reservedRecipients: totals.rows[0].reserved, requiredRecipients: 5 }, origin);
      }
      const input = await bodyJson(req);
      const uid = typeof input.uid === "string" ? input.uid.trim() : "";
      if (!uid || uid.length > 256) return send(res, 400, { error: "A valid authenticated Pi user UID is required." }, origin);
      const player = await pool.query("SELECT uid FROM players WHERE uid=$1", [uid]);
      if (!player.rowCount) return send(res, 404, { error: "The recipient must first sign in to PICHESS with Pi." }, origin);

      const client = await pool.connect();
      const payoutId = randomUUID();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(741202620)");
        const existing = await client.query("SELECT status,payment_id,txid FROM pi_a2u_test_payouts WHERE recipient_uid=$1", [uid]);
        if (existing.rowCount) {
          await client.query("ROLLBACK");
          return send(res, 409, { error: "A payout record already exists for this user; it will not be paid twice.", payout: existing.rows[0] }, origin);
        }
        const count = await client.query("SELECT COUNT(*)::int AS total FROM pi_a2u_test_payouts");
        if (count.rows[0].total >= 5) {
          await client.query("ROLLBACK");
          return send(res, 409, { error: "The five-recipient Testnet verification batch is already full." }, origin);
        }
        await client.query(
          "INSERT INTO pi_a2u_test_payouts(id,recipient_uid,amount,status) VALUES($1,$2,$3,'processing')",
          [payoutId, uid, TESTNET_A2U_AMOUNT]
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }

      try {
        const pi = createTestnetPiClient();
        const paymentId = await pi.createPayment({
          amount: TESTNET_A2U_AMOUNT,
          memo: TESTNET_A2U_MEMO,
          metadata: { app: "PICHESS", purpose: "testnet-a2u-eligibility", payoutId },
          uid
        });
        await pool.query(
          "UPDATE pi_a2u_test_payouts SET payment_id=$2,status='created',updated_at=NOW() WHERE id=$1",
          [payoutId, paymentId]
        );
        const txid = await pi.submitPayment(paymentId);
        await pool.query(
          "UPDATE pi_a2u_test_payouts SET txid=$2,status='submitted',updated_at=NOW() WHERE id=$1",
          [payoutId, txid]
        );
        const completed = await pi.completePayment(paymentId, txid);
        const paymentStatus = completed?.status || {};
        if (paymentStatus.transaction_verified !== true || paymentStatus.developer_completed !== true) {
          await pool.query(
            "UPDATE pi_a2u_test_payouts SET status='verification_pending',updated_at=NOW() WHERE id=$1",
            [payoutId]
          );
          return send(res, 202, { status: "verification_pending", paymentId, txid, message: "Pi has not yet confirmed every completion flag. Do not retry this recipient." }, origin);
        }
        await pool.query(
          "UPDATE pi_a2u_test_payouts SET status='completed',updated_at=NOW() WHERE id=$1",
          [payoutId]
        );
        const total = await pool.query("SELECT COUNT(*)::int AS total FROM pi_a2u_test_payouts WHERE status='completed'");
        return send(res, 200, { status: "completed", paymentId, txid, completedRecipients: total.rows[0].total, requiredRecipients: 5 }, origin);
      } catch (error) {
        await pool.query(
          "UPDATE pi_a2u_test_payouts SET status=CASE WHEN payment_id IS NULL THEN 'failed_before_creation' ELSE 'needs_reconciliation' END,error_message=$2,updated_at=NOW() WHERE id=$1",
          [payoutId, String(error?.message || "Pi A2U payment failed").slice(0, 500)]
        );
        return send(res, 502, { error: "The payout did not complete cleanly. Its record is locked against duplicate payment and must be reconciled before any retry." }, origin);
      }
    }

    if (req.method === "POST" && url.pathname === "/api/auth/pi-signin") {
      const input = await bodyJson(req);
      if (typeof input.accessToken !== "string" || input.accessToken.trim().length < 20 || input.accessToken.length > 4096)
        return send(res,400,{error:"Pi access token required"},origin);
      let identity;
      try {
        identity = await verifyPiSignInToken(input.accessToken);
      } catch (error) {
        if (error?.status === 401) return send(res,401,{error:"رفض Pi رمز تسجيل الدخول. أعد تسجيل الدخول من Pi Browser."},origin);
        return send(res,502,{error:"تعذر التحقق من هوية Pi حالياً."},origin);
      }
      await pool.query(`INSERT INTO players(uid,username) VALUES($1,$2)
        ON CONFLICT(uid) DO UPDATE SET username=EXCLUDED.username,updated_at=NOW()`,[identity.uid,identity.username]);
      const sessionToken = sign({...identity,exp:Math.floor(Date.now()/1000)+3600});
      await pool.query("INSERT INTO player_sessions(id,uid,expires_at) VALUES($1,$2,NOW()+INTERVAL '1 hour')",[randomUUID(),identity.uid]);
      return send(res,200,{user:identity,sessionToken,expiresIn:3600},origin);
    }

    if (req.method === "POST" && url.pathname === "/api/auth/pi") {
      const input = await bodyJson(req);
      if (typeof input.accessToken !== "string" || input.accessToken.length < 20 || input.accessToken.length > 4096)
        return send(res,400,{error:"Pi access token required"},origin);
      let verified;
      try {
        verified = await exchangePiAccessToken(input.accessToken);
      } catch (error) {
        if (error?.status === 401) return send(res,401,{error:"رفض App Studio رمز Pi. أعد تسجيل الدخول من Pi Browser."},origin);
        if (error?.status === 502) return send(res,502,{error:error.message},origin);
        return send(res,502,{error:"تعذر الوصول إلى خدمة التحقق من Pi App Studio."},origin);
      }
      const identity = verifiedIdentity(verified); 
      if (!identity) return send(res,502,{error:"App Studio did not return a verified user identity"},origin);
      await pool.query(`INSERT INTO players(uid,username) VALUES($1,$2)
        ON CONFLICT(uid) DO UPDATE SET username=EXCLUDED.username,updated_at=NOW()`,[identity.uid,identity.username]);
      const sessionToken = sign({...identity,exp:Math.floor(Date.now()/1000)+3600});
      await pool.query("INSERT INTO player_sessions(id,uid,expires_at) VALUES($1,$2,NOW()+INTERVAL '1 hour')",[randomUUID(),identity.uid]);
      return send(res,200,{user:identity,sessionToken,expiresIn:3600},origin);
    }

    if (req.method === "GET" && url.pathname === "/api/leaderboard") {
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") || 10)));
      const result = await pool.query("SELECT username,rating,games_played,wins FROM players ORDER BY rating DESC,games_played DESC LIMIT $1",[limit]);
      return send(res,200,{players:result.rows},origin);
    }
    if (req.method === "GET" && url.pathname === "/api/tournaments") {
      const result = await pool.query(`SELECT t.id,t.name,CASE WHEN t.status='registration' THEN 'open' ELSE t.status END AS status,t.starts_at,t.max_players,p.username AS organizer,
        COUNT(tp.uid)::int AS entrants FROM tournaments t JOIN players p ON p.uid=t.organizer_uid
        LEFT JOIN tournament_players tp ON tp.tournament_id=t.id
        GROUP BY t.id,p.username ORDER BY t.created_at DESC LIMIT 100`);
      return send(res,200,{tournaments:result.rows},origin);
    }
    const auth = String(req.headers.authorization || "");
    const session = verify(auth.startsWith("Bearer ") ? auth.slice(7) : "");
    if (req.method === "GET" && url.pathname === "/api/me") {
      return session ? send(res,200,{uid:session.uid,username:session.username,expiresAt:session.exp},origin)
        : send(res,401,{error:"Unauthorized"},origin);
    }
    if (!session) return send(res,401,{error:"Pi sign-in required"},origin);

    if (req.method === "GET" && url.pathname === "/api/profile") {
      const result = await pool.query("SELECT rating,games_played,wins,draws,losses,created_at FROM players WHERE uid=$1",[session.uid]);
      const recent = await pool.query(
        `SELECT g.id,g.result,g.created_at,g.white_rating_delta,g.black_rating_delta,
          CASE WHEN g.white_uid=$1 THEN black.username ELSE white.username END AS opponent,
          CASE WHEN g.white_uid=$1 THEN 'white' ELSE 'black' END AS color,
          CASE WHEN g.white_uid=$1 THEN g.white_rating_delta ELSE g.black_rating_delta END AS rating_delta,
          CASE WHEN (g.result='white-wins' AND g.white_uid=$1) OR (g.result='black-wins' AND g.black_uid=$1) THEN 'win'
               WHEN g.result='draw' THEN 'draw' ELSE 'loss' END AS outcome
         FROM games g
         JOIN players white ON white.uid=g.white_uid
         JOIN players black ON black.uid=g.black_uid
         WHERE g.white_uid=$1 OR g.black_uid=$1
         ORDER BY g.created_at DESC LIMIT 10`,
        [session.uid]
      );
      return send(res,200,{profile:result.rows[0] || null,games:recent.rows},origin);
    }
    if (req.method === "GET" && url.pathname === "/api/players") {
      const query = String(url.searchParams.get("q") || "").trim().replace(/^@/,"").slice(0,64);
      if (query.length < 2) return send(res,200,{players:[]},origin);
      const escaped = query.replace(/[\\%_]/g, character => "\\" + character);
      const result = await pool.query(
        `SELECT username,rating,games_played,wins
         FROM players WHERE uid<>$1 AND username ILIKE $2 ESCAPE E'\\\\'
         ORDER BY rating DESC,games_played DESC LIMIT 20`,
        [session.uid,"%"+escaped+"%"]
      );
      return send(res,200,{players:result.rows},origin);
    }
    if (req.method === "GET" && url.pathname === "/api/challenges") {
      await pool.query(`WITH expired AS (
        UPDATE chess_challenges SET status='expired',responded_at=NOW()
        WHERE status='pending' AND expires_at<=NOW() RETURNING room_id
      )
      UPDATE chess_rooms SET status='finished',updated_at=NOW()
      WHERE id IN (SELECT room_id FROM expired)`);
      const result = await pool.query(
        `SELECT c.id,c.room_id,c.status,c.created_at,c.expires_at,
          challenger.username AS challenger,challenged.username AS challenged,
          (c.challenged_uid=$1) AS incoming
         FROM chess_challenges c
         JOIN players challenger ON challenger.uid=c.challenger_uid
         JOIN players challenged ON challenged.uid=c.challenged_uid
         WHERE c.challenger_uid=$1 OR c.challenged_uid=$1
         ORDER BY c.created_at DESC LIMIT 30`,
        [session.uid]
      );
      return send(res,200,{challenges:result.rows},origin);
    }
    if (req.method === "POST" && url.pathname === "/api/challenges") {
      const input = await bodyJson(req);
      await pool.query(`WITH expired AS (
        UPDATE chess_challenges SET status='expired',responded_at=NOW()
        WHERE status='pending' AND expires_at<=NOW() RETURNING room_id
      )
      UPDATE chess_rooms SET status='finished',updated_at=NOW()
      WHERE id IN (SELECT room_id FROM expired)`);
      const username = typeof input.username === "string" ? input.username.trim().replace(/^@/,"").slice(0,64) : "";
      if (!username) return send(res,400,{error:"أدخل اسم لاعب Pi لإرسال التحدي."},origin);
      const opponent = await pool.query("SELECT uid,username FROM players WHERE LOWER(username)=LOWER($1)",[username]);
      if (!opponent.rowCount) return send(res,404,{error:"لم يتم العثور على لاعب مسجل بهذا الاسم."},origin);
      if (opponent.rows[0].uid === session.uid) return send(res,400,{error:"لا يمكنك تحدي نفسك."},origin);
      const client = await pool.connect();
      const id = randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
      const roomId = randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
      try {
        await client.query("BEGIN");
        const duplicate = await client.query(
          "SELECT id FROM chess_challenges WHERE challenger_uid=$1 AND challenged_uid=$2 AND status='pending' AND expires_at>NOW()",
          [session.uid,opponent.rows[0].uid]
        );
        if (duplicate.rowCount) {
          await client.query("ROLLBACK");
          return send(res,409,{error:"لديك تحدٍّ معلّق لهذا اللاعب بالفعل.",challengeId:duplicate.rows[0].id},origin);
        }
        await client.query("INSERT INTO chess_rooms(id,fen,status) VALUES($1,$2,'waiting')",[roomId,new Chess().fen()]);
        await client.query("INSERT INTO chess_room_players(room_id,uid,color) VALUES($1,$2,'w')",[roomId,session.uid]);
        await client.query(
          "INSERT INTO chess_challenges(id,challenger_uid,challenged_uid,room_id) VALUES($1,$2,$3,$4)",
          [id,session.uid,opponent.rows[0].uid,roomId]
        );
        await client.query("COMMIT");
        return send(res,201,{challengeId:id,roomId,opponent:opponent.rows[0].username,status:"pending"},origin);
      } catch (error) {
        await client.query("ROLLBACK");
        if (error?.code === "23505") return send(res,409,{error:"لديك تحدٍّ معلّق لهذا اللاعب بالفعل."},origin);
        throw error;
      }
      finally { client.release(); }
    }
    const challengeAction = url.pathname.match(/^\/api\/challenges\/([A-Z0-9]{12})\/(accept|decline)$/i);
    if (req.method === "POST" && challengeAction) {
      const challengeId = challengeAction[1].toUpperCase();
      const action = challengeAction[2].toLowerCase();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const found = await client.query(
          "SELECT id,challenger_uid,challenged_uid,room_id,status,expires_at FROM chess_challenges WHERE id=$1 FOR UPDATE",
          [challengeId]
        );
        if (!found.rowCount) { await client.query("ROLLBACK"); return send(res,404,{error:"التحدي غير موجود."},origin); }
        const challenge = found.rows[0];
        if (challenge.challenged_uid !== session.uid) { await client.query("ROLLBACK"); return send(res,403,{error:"هذا التحدي ليس موجهاً إليك."},origin); }
        if (challenge.status !== "pending" || new Date(challenge.expires_at).getTime() <= Date.now()) {
          if (challenge.status === "pending") {
            await client.query("UPDATE chess_challenges SET status='expired',responded_at=NOW() WHERE id=$1",[challengeId]);
            await client.query("UPDATE chess_rooms SET status='finished',updated_at=NOW() WHERE id=$1",[challenge.room_id]);
          }
          await client.query("COMMIT");
          return send(res,409,{error:"انتهت صلاحية هذا التحدي أو تمت الإجابة عنه."},origin);
        }
        if (action === "decline") {
          await client.query("UPDATE chess_challenges SET status='declined',responded_at=NOW() WHERE id=$1",[challengeId]);
          await client.query("UPDATE chess_rooms SET status='finished',updated_at=NOW() WHERE id=$1",[challenge.room_id]);
          await client.query("COMMIT");
          return send(res,200,{status:"declined"},origin);
        }
        const room = await client.query("SELECT status FROM chess_rooms WHERE id=$1 FOR UPDATE",[challenge.room_id]);
        if (!room.rowCount || room.rows[0].status !== "waiting") {
          await client.query("ROLLBACK");
          return send(res,409,{error:"الغرفة لم تعد متاحة."},origin);
        }
        await client.query("INSERT INTO chess_room_players(room_id,uid,color) VALUES($1,$2,'b')",[challenge.room_id,session.uid]);
        await client.query("UPDATE chess_rooms SET status='playing',updated_at=NOW() WHERE id=$1",[challenge.room_id]);
        await client.query("UPDATE chess_challenges SET status='accepted',responded_at=NOW() WHERE id=$1",[challengeId]);
        await client.query("COMMIT");
        return send(res,200,{status:"accepted",roomId:challenge.room_id},origin);
      } catch (error) { await client.query("ROLLBACK"); throw error; }
      finally { client.release(); }
    }
    if (req.method === "POST" && url.pathname === "/api/matchmaking/join") {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        // Serialize queue admission so two simultaneous first-time joins cannot both miss each other.
        await client.query("SELECT pg_advisory_xact_lock(741202612)");
        const existing = await client.query(
          `SELECT q.room_id,r.status AS room_status
           FROM matchmaking_queue q LEFT JOIN chess_rooms r ON r.id=q.room_id
           WHERE q.uid=$1 FOR UPDATE OF q`,
          [session.uid]
        );
        if (existing.rows[0]?.room_id && existing.rows[0].room_status !== "finished") {
          await client.query("COMMIT");
          return send(res,200,{status:"matched",roomId:existing.rows[0].room_id},origin);
        }
        if (existing.rows[0]?.room_id) {
          await client.query("DELETE FROM matchmaking_queue WHERE uid=$1",[session.uid]);
        }
        // Remove abandoned queue entries, then prefer a close-rated opponent without starving older players.
        await client.query("DELETE FROM matchmaking_queue WHERE room_id IS NULL AND queued_at < NOW()-INTERVAL '5 minutes'");
        const opponent = await client.query(
          `SELECT q.uid
           FROM matchmaking_queue q
           JOIN players candidate ON candidate.uid=q.uid
           JOIN players current_player ON current_player.uid=$1
           WHERE q.uid<>$1 AND q.room_id IS NULL
           ORDER BY
             CASE WHEN q.queued_at < NOW()-INTERVAL '20 seconds' THEN 0 ELSE 1 END,
             ABS(candidate.rating-current_player.rating),
             q.queued_at ASC
           LIMIT 1
           FOR UPDATE OF q SKIP LOCKED`,
          [session.uid]
        );
        if (!opponent.rowCount) {
          await client.query("INSERT INTO matchmaking_queue(uid,room_id) VALUES($1,NULL) ON CONFLICT(uid) DO UPDATE SET queued_at=NOW(),room_id=NULL",[session.uid]);
          await client.query("COMMIT");
          return send(res,200,{status:"waiting"},origin);
        }
        const otherUid=opponent.rows[0].uid;
        const roomId=randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
        await client.query("INSERT INTO chess_rooms(id,fen,status) VALUES($1,$2,'playing')",[roomId,new Chess().fen()]);
        await client.query("INSERT INTO chess_room_players(room_id,uid,color) VALUES($1,$2,'w'),($1,$3,'b')",[roomId,otherUid,session.uid]);
        await client.query("UPDATE matchmaking_queue SET room_id=$2 WHERE uid IN ($1,$3)",[otherUid,roomId,session.uid]);
        await client.query("COMMIT");
        return send(res,200,{status:"matched",roomId,color:"b"},origin);
      } catch (error) { await client.query("ROLLBACK"); throw error; }
      finally { client.release(); }
    }
    if (req.method === "GET" && url.pathname === "/api/matchmaking/status") {
      // Polling is the queue heartbeat: active waiters must not be removed as stale.
      await pool.query("UPDATE matchmaking_queue SET queued_at=NOW() WHERE uid=$1 AND room_id IS NULL",[session.uid]);
      const result=await pool.query("SELECT room_id FROM matchmaking_queue WHERE uid=$1",[session.uid]);
      return send(res,200,result.rows[0]?.room_id ? {status:"matched",roomId:result.rows[0].room_id}:{status:result.rowCount ? "waiting" : "idle"},origin);
    }
    if (req.method === "POST" && url.pathname === "/api/matchmaking/leave") {
      await pool.query("DELETE FROM matchmaking_queue WHERE uid=$1",[session.uid]);
      return send(res,200,{left:true},origin);
    }
    const socketTicketMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{12})\/socket-ticket$/i);
    if (req.method === "POST" && socketTicketMatch) {
      const roomId = socketTicketMatch[1].toUpperCase();
      const room = await pool.query("SELECT status FROM chess_rooms WHERE id=$1", [roomId]);
      if (!room.rowCount || room.rows[0].status === "finished")
        return send(res, 404, { error: "Room not found or already finished." }, origin);
      const ticket = randomBytes(32).toString("base64url");
      const ticketHash = createHash("sha256").update(ticket).digest("hex");
      await pool.query("DELETE FROM websocket_tickets WHERE expires_at<=NOW() OR consumed_at<=NOW()-INTERVAL '10 minutes'");
      await pool.query(
        "INSERT INTO websocket_tickets(ticket_hash,room_id,uid,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '30 seconds')",
        [ticketHash, roomId, session.uid]
      );
      return send(res, 201, { ticket, expiresIn: 30 }, origin);
    }
    if (req.method === "POST" && url.pathname === "/api/rooms") {
      const id = randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("INSERT INTO chess_rooms(id,fen,status) VALUES($1,$2,'waiting')",[id,new Chess().fen()]);
        await client.query("INSERT INTO chess_room_players(room_id,uid,color) VALUES($1,$2,'w')",[id,session.uid]);
        await client.query("COMMIT");
        return send(res,201,{roomId:id},origin);
      } catch (error) { await client.query("ROLLBACK"); throw error; }
      finally { client.release(); }
    }
    const gameDetailMatch = url.pathname.match(/^\/api\/games\/([0-9a-f-]{36})$/i);
    if (req.method === "GET" && gameDetailMatch) {
      const result = await pool.query(
        `SELECT g.id,g.result,g.moves_json,g.created_at,
          CASE WHEN g.white_uid=$1 THEN black.username ELSE white.username END AS opponent,
          CASE WHEN g.white_uid=$1 THEN 'white' ELSE 'black' END AS color,
          CASE WHEN g.white_uid=$1 THEN g.white_rating_delta ELSE g.black_rating_delta END AS rating_delta
         FROM games g
         JOIN players white ON white.uid=g.white_uid
         JOIN players black ON black.uid=g.black_uid
         WHERE g.id=$2 AND (g.white_uid=$1 OR g.black_uid=$1)`,
        [session.uid,gameDetailMatch[1]]
      );
      if (!result.rowCount) return send(res,404,{error:"المباراة غير موجودة أو لا تملك صلاحية عرضها."},origin);
      return send(res,200,{game:result.rows[0]},origin);
    }
    if (req.method === "GET" && url.pathname === "/api/games") {
      const requestedLimit = Number(url.searchParams.get("limit") || 10);
      const limit = Number.isFinite(requestedLimit) ? Math.min(50, Math.max(1, Math.trunc(requestedLimit))) : 10;
      const result = await pool.query(
        `SELECT g.id,
          CASE WHEN g.white_uid=$1 THEN black.username ELSE white.username END AS opponent,
          CASE WHEN g.result='draw' THEN 'draw'
               WHEN (g.result='white-wins' AND g.white_uid=$1) OR (g.result='black-wins' AND g.black_uid=$1) THEN 'win'
               ELSE 'loss' END AS outcome,
          CASE WHEN g.white_uid=$1 THEN 'white' ELSE 'black' END AS color,
          g.created_at,
          CASE WHEN g.white_uid=$1 THEN g.white_rating_delta ELSE g.black_rating_delta END AS rating_delta
         FROM games g
         JOIN players white ON white.uid=g.white_uid
         JOIN players black ON black.uid=g.black_uid
         WHERE g.white_uid=$1 OR g.black_uid=$1
         ORDER BY g.created_at DESC LIMIT $2`,
        [session.uid, limit]
      );
      return send(res,200,{games:result.rows},origin);
    }
    if (req.method === "POST" && url.pathname === "/api/tournaments") {
      const input = await bodyJson(req);
      const name = typeof input.name === "string" ? input.name.trim() : "";
      const maxPlayers = Number(input.maxPlayers);
      if (name.length < 3 || name.length > 100 || !Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 256)
        return send(res,400,{error:"اسم البطولة أو عدد اللاعبين غير صالح."},origin);
      const id = randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("INSERT INTO tournaments(id,name,max_players,organizer_uid,status) VALUES($1,$2,$3,$4,'open')",[id,name,maxPlayers,session.uid]);
        await client.query("INSERT INTO tournament_players(tournament_id,uid) VALUES($1,$2)",[id,session.uid]);
        await client.query("COMMIT");
        return send(res,201,{id},origin);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }
    const joinMatch = url.pathname.match(new RegExp("^/api/tournaments/([A-Z0-9]{12})/join$","i"));
    if (req.method === "POST" && joinMatch) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const found = await client.query("SELECT max_players,status FROM tournaments WHERE id=$1 FOR UPDATE",[joinMatch[1].toUpperCase()]);
        if (!found.rowCount) { await client.query("ROLLBACK"); return send(res,404,{error:"البطولة غير موجودة."},origin); }
        if (!["registration","open"].includes(found.rows[0].status)) { await client.query("ROLLBACK"); return send(res,409,{error:"التسجيل في هذه البطولة مغلق."},origin); }
        const tournamentId = joinMatch[1].toUpperCase();
        const alreadyJoined = await client.query("SELECT 1 FROM tournament_players WHERE tournament_id=$1 AND uid=$2",[tournamentId,session.uid]);
        if (alreadyJoined.rowCount) {
          await client.query("COMMIT");
          return send(res,200,{joined:true,alreadyJoined:true},origin);
        }
        const count = await client.query("SELECT COUNT(*)::int AS n FROM tournament_players WHERE tournament_id=$1",[tournamentId]);
        if (count.rows[0].n >= found.rows[0].max_players) { await client.query("ROLLBACK"); return send(res,409,{error:"اكتمل عدد المشاركين."},origin); }
        await client.query("INSERT INTO tournament_players(tournament_id,uid) VALUES($1,$2)",[tournamentId,session.uid]);
        await client.query("COMMIT");
        return send(res,200,{joined:true},origin);
      } catch (error) { await client.query("ROLLBACK"); throw error; }
      finally { client.release(); }
    }
    if (url.pathname.startsWith("/api/rooms") || url.pathname.startsWith("/api/matchmaking"))
      return send(res,404,{error:"Room endpoint not found"},origin);
    return send(res,404,{error:"Not found"},origin);
  } catch (error) {
    const status = Number(error?.status) || 500;
    if (status >= 500) console.error("API request failed:", error);
    return send(res,status,{error:status === 500 ? "Internal server error" : error.message},origin);
  }
});

const webSockets = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
const roomConnections = new Map();
function roomClients(roomId) { return roomConnections.get(roomId) || new Map(); }
function broadcastRoom(roomId, payload) {
  for (const [client, info] of roomClients(roomId)) {
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ ...payload, you: info.color }));
  }
}
async function publishRoomState(roomId) {
  const result = await pool.query("SELECT fen,status,result,moves_json FROM chess_rooms WHERE id=$1",[roomId]);
  if (!result.rowCount) return;
  const connected = roomClients(roomId);
  const moves = Array.isArray(result.rows[0].moves_json) ? result.rows[0].moves_json : [];
  broadcastRoom(roomId,{type:"state",fen:result.rows[0].fen,moves,status:result.rows[0].status,result:result.rows[0].result || undefined,players:connected.size});
}

async function completeGame(client, roomId, gameResult, moves) {
  const seats = await client.query(
    "SELECT uid,color FROM chess_room_players WHERE room_id=$1 ORDER BY color",
    [roomId]
  );
  const white = seats.rows.find(row => row.color === "w");
  const black = seats.rows.find(row => row.color === "b");
  await client.query(
    "UPDATE chess_rooms SET status='finished',result=$2,updated_at=NOW() WHERE id=$1",
    [roomId, gameResult]
  );
  if (!white || !black) return;

  const ratings = await client.query(
    "SELECT uid,rating FROM players WHERE uid=ANY($1::text[]) ORDER BY uid FOR UPDATE",
    [[white.uid, black.uid]]
  );
  const byUid = new Map(ratings.rows.map(row => [row.uid, Number(row.rating)]));
  const whiteOld = byUid.get(white.uid);
  const blackOld = byUid.get(black.uid);
  if (!Number.isFinite(whiteOld) || !Number.isFinite(blackOld)) {
    throw new Error("Cannot finalize a game without both player profiles.");
  }

  const delta = calculateEloDelta(whiteOld, blackOld, gameResult, 32);
  const whiteNew = Math.max(100, Math.min(4000, whiteOld + delta.whiteDelta));
  const blackNew = Math.max(100, Math.min(4000, blackOld + delta.blackDelta));
  const whiteDelta = whiteNew - whiteOld;
  const blackDelta = blackNew - blackOld;

  const updatePlayer = async (uid, rating, outcome) => {
    await client.query(
      `UPDATE players SET rating=$2,games_played=games_played+1,
        wins=wins+$3,draws=draws+$4,losses=losses+$5,updated_at=NOW()
        WHERE uid=$1`,
      [uid, rating, outcome === "win" ? 1 : 0, outcome === "draw" ? 1 : 0, outcome === "loss" ? 1 : 0]
    );
  };
  const whiteOutcome = gameResult === "draw" ? "draw" : gameResult === "white-wins" ? "win" : "loss";
  const blackOutcome = gameResult === "draw" ? "draw" : gameResult === "black-wins" ? "win" : "loss";
  await updatePlayer(white.uid, whiteNew, whiteOutcome);
  await updatePlayer(black.uid, blackNew, blackOutcome);

  const room = await client.query("SELECT game_number FROM chess_rooms WHERE id=$1",[roomId]);
  await client.query(
    `INSERT INTO games(id,room_id,game_number,white_uid,black_uid,result,moves_json,white_rating_delta,black_rating_delta)
      VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)
      ON CONFLICT(room_id,game_number) DO NOTHING`,
    [randomUUID(), roomId, room.rows[0].game_number, white.uid, black.uid, gameResult, JSON.stringify(moves), whiteDelta, blackDelta]
  );
}
server.on("upgrade", async (request, socket, head) => {
  const url = new URL(request.url || "/", "http://localhost");
  const match = url.pathname.match(new RegExp("^/api/rooms/([A-Z0-9]{12})$","i"));
  const origin = request.headers.origin || "";
  if (!match || (origin && ALLOWED_ORIGIN && origin !== ALLOWED_ORIGIN) || !pool) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n"); socket.destroy(); return;
  }
  const roomId = match[1].toUpperCase();
  const ticket = url.searchParams.get("ticket") || "";
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(ticket)) { socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n"); socket.destroy(); return; }
  try {
    const client = await pool.connect();
    let seat;
    let session;
    try {
      await client.query("BEGIN");
      const room = await client.query(
        "SELECT id,status FROM chess_rooms WHERE id=$1 FOR UPDATE",
        [roomId]
      );
      if (!room.rowCount || room.rows[0].status === "finished") {
        await client.query("ROLLBACK");
        socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
        socket.destroy();
        return;
      }
      const ticketHash = createHash("sha256").update(ticket).digest("hex");
      const consumed = await client.query(
        "UPDATE websocket_tickets SET consumed_at=NOW() WHERE ticket_hash=$1 AND room_id=$2 AND expires_at>NOW() AND consumed_at IS NULL RETURNING uid",
        [ticketHash, roomId]
      );
      if (!consumed.rowCount) {
        await client.query("ROLLBACK");
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      const player = await client.query("SELECT uid,username FROM players WHERE uid=$1", [consumed.rows[0].uid]);
      if (!player.rowCount) {
        await client.query("ROLLBACK");
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      session = { uid: player.rows[0].uid, username: player.rows[0].username };
      seat = await client.query(
        "SELECT color FROM chess_room_players WHERE room_id=$1 AND uid=$2",
        [roomId,session.uid]
      );
      if (!seat.rowCount) {
        const seats = await client.query(
          "SELECT color FROM chess_room_players WHERE room_id=$1",
          [roomId]
        );
        const color = !seats.rows.some(row => row.color === "w")
          ? "w"
          : !seats.rows.some(row => row.color === "b") ? "b" : null;
        if (!color) {
          await client.query("ROLLBACK");
          socket.write("HTTP/1.1 409 Conflict\r\n\r\n");
          socket.destroy();
          return;
        }
        seat = await client.query(
          "INSERT INTO chess_room_players(room_id,uid,color) VALUES($1,$2,$3) RETURNING color",
          [roomId,session.uid,color]
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    webSockets.handleUpgrade(request,socket,head,ws => {
      const clients = roomClients(roomId);
      for (const [existing, existingInfo] of clients) {
        if (existingInfo.uid === session.uid) {
          clients.delete(existing);
          existing.close(4001, "Session reconnected");
        }
      }
      clients.set(ws,{uid:session.uid,username:session.username,color:seat.rows[0].color});
      roomConnections.set(roomId,clients);
      void publishRoomState(roomId);
      for (const client of clients.keys()) if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({type:"player-count",count:clients.size}));
      let lastChatAt = 0;
      let lastSignalAt = 0;
      ws.on("message",async raw=>{
        try {
          const message=JSON.parse(String(raw));
          if (!message || typeof message.type !== "string") return;
          const info=clients.get(ws);
          if (!info) return;
          if (message.type === "move") {
            const client = await pool.connect();
            try {
              await client.query("BEGIN");
              const current = await client.query(
                "SELECT fen,status,moves_json FROM chess_rooms WHERE id=$1 FOR UPDATE",
                [roomId]
              );
              if (!current.rowCount || current.rows[0].status === "finished") {
                await client.query("ROLLBACK");
                return;
              }
              const game = new Chess(current.rows[0].fen);
              const currentMoves = Array.isArray(current.rows[0].moves_json) ? current.rows[0].moves_json : [];
              const validation = applyRailwayOnlineMove(game, info.color, message, currentMoves.length);
              if (!validation.ok) {
                await client.query("ROLLBACK");
                const errorMessage = validation.reason === "stale-position"
                  ? "تغير وضع الرقعة؛ تمت مزامنة المباراة. حاول مجدداً."
                  : validation.reason === "wrong-turn" ? "ليس دورك في اللعب." : "النقلة غير صالحة.";
                ws.send(JSON.stringify({type:"error",message:errorMessage}));
                await publishRoomState(roomId);
                return;
              }
              const move = validation.move;
              const moves = [...currentMoves, move.san];
              const result = game.isCheckmate()
                ? (game.turn() === "w" ? "black-wins" : "white-wins")
                : game.isDraw() ? "draw" : null;
              if (result) {
                await client.query(
                  "UPDATE chess_rooms SET fen=$2,moves_json=$3::jsonb,updated_at=NOW() WHERE id=$1",
                  [roomId,game.fen(),JSON.stringify(moves)]
                );
                await completeGame(client, roomId, result, moves);
              } else {
                await client.query(
                  "UPDATE chess_rooms SET fen=$2,moves_json=$3::jsonb,status='playing',updated_at=NOW() WHERE id=$1",
                  [roomId,game.fen(),JSON.stringify(moves)]
                );
              }
              await client.query("COMMIT");
            } catch (error) {
              await client.query("ROLLBACK");
              throw error;
            } finally {
              client.release();
            }
            await publishRoomState(roomId);
          } else if (message.type === "chat") {
            const now = Date.now();
            if (now - lastChatAt < 700) return;
            lastChatAt = now;
            const text=typeof message.text==="string" ? message.text.trim().slice(0,500) : "";
            if (text) for (const [client] of clients) if (client.readyState===WebSocket.OPEN) client.send(JSON.stringify({type:"chat",username:info.username,text,sentAt:now}));
          } else if (message.type === "rtc-signal") {
            const now = Date.now();
            if (now - lastSignalAt < 40) return;
            lastSignalAt = now;
            const signal=message.signal;
            if (!signal || !["offer","answer","candidate"].includes(signal.type)) return;
            if (signal.type === "candidate" && (typeof signal.candidate !== "string" || signal.candidate.length > 4096)) return;
            if (signal.type !== "candidate" && (typeof signal.sdp !== "string" || signal.sdp.length > 12000)) return;
            for (const [client] of clients) if (client!==ws && client.readyState===WebSocket.OPEN) client.send(JSON.stringify({type:"rtc-signal",signal}));
          } else if (message.type === "resign") {
            const client = await pool.connect();
            try {
              await client.query("BEGIN");
              const current = await client.query(
                "SELECT status,moves_json FROM chess_rooms WHERE id=$1 FOR UPDATE",
                [roomId]
              );
              if (!current.rowCount || current.rows[0].status === "finished") {
                await client.query("ROLLBACK");
                return;
              }
              const result = info.color === "w" ? "black-wins" : "white-wins";
              const moves = Array.isArray(current.rows[0].moves_json) ? current.rows[0].moves_json : [];
              await completeGame(client, roomId, result, moves);
              await client.query("COMMIT");
            } catch (error) {
              await client.query("ROLLBACK");
              throw error;
            } finally {
              client.release();
            }
            await publishRoomState(roomId);
          } else if (message.type === "rematch") {
            const client = await pool.connect();
            try {
              await client.query("BEGIN");
              const current = await client.query("SELECT status FROM chess_rooms WHERE id=$1 FOR UPDATE",[roomId]);
              if (!current.rowCount || current.rows[0].status !== "finished") {
                await client.query("ROLLBACK");
                ws.send(JSON.stringify({type:"error",message:"لا يمكن بدء إعادة المباراة قبل انتهاء المباراة الحالية."}));
                return;
              }
              const seats = await client.query("SELECT uid FROM chess_room_players WHERE room_id=$1",[roomId]);
              if (seats.rowCount !== 2 || !seats.rows.some(row => row.uid === info.uid)) {
                await client.query("ROLLBACK");
                ws.send(JSON.stringify({type:"error",message:"لا يمكن إعادة المباراة دون وجود اللاعبين الأصليين."}));
                return;
              }
              const consent = rematchConsensus.vote(roomId, info.uid);
              if (!consent.ready) {
                await client.query("ROLLBACK");
                ws.send(JSON.stringify({type:"error",message:"تم إرسال طلب إعادة المباراة. ننتظر موافقة اللاعب الآخر."}));
                for (const [peer] of clients) if (peer !== ws && peer.readyState === WebSocket.OPEN)
                  peer.send(JSON.stringify({type:"rematch-request",from:info.username}));
                return;
              }
              await client.query(
                "UPDATE chess_rooms SET fen=$2,status='playing',result=NULL,moves_json='[]'::jsonb,game_number=game_number+1,updated_at=NOW() WHERE id=$1",
                [roomId,new Chess().fen()]
              );
              await client.query("COMMIT");
              rematchConsensus.clear(roomId);
            } catch (error) {
              await client.query("ROLLBACK");
              throw error;
            } finally {
              client.release();
            }
            await publishRoomState(roomId);
          }
        } catch (error) { console.error("Room message failed:",error); }
      });
      ws.on("close",()=>{
        clients.delete(ws);
        for (const [client] of clients) if (client.readyState===WebSocket.OPEN) client.send(JSON.stringify({type:"player-disconnected"}));
        if (!clients.size) roomConnections.delete(roomId);
        else for (const [client] of clients) if (client.readyState===WebSocket.OPEN) client.send(JSON.stringify({type:"player-count",count:clients.size}));
      });
    });
  } catch (error) { console.error("WebSocket upgrade failed:",error); socket.destroy(); }
});

server.listen(PORT,"0.0.0.0",async()=>{
  console.log("Pi Chess Railway API listening on",PORT);
  try { await initDb(); console.log("PostgreSQL schema ready"); }
  catch (error) { console.error("PostgreSQL initialization failed:",error); }
});
process.on("SIGTERM",async()=>{server.close();await pool?.end();process.exit(0);});

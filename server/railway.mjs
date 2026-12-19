import { createServer } from "node:http";
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
const PORT = Number(process.env.PORT || 8080);
const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "";
const APP_STUDIO_LOGIN_URL = "https://backend.appstudio-u7cm9zhmha0ruwv8.piappengine.com/pi/auth/v1/login";
const pool = DATABASE_URL ? new Pool({ connectionString: DATABASE_URL, ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false }, max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 }) : null;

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
  const headers = { "content-type":"application/json; charset=utf-8", "cache-control":"no-store", "x-content-type-options":"nosniff", "vary":"Origin" };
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
    CREATE TABLE IF NOT EXISTS tournaments (
      id VARCHAR(12) PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'registration',
      starts_at TIMESTAMPTZ,
      max_players INTEGER NOT NULL CHECK (max_players BETWEEN 2 AND 256),
      organizer_uid TEXT NOT NULL REFERENCES players(uid),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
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

    if (req.method === "POST" && url.pathname === "/api/auth/pi") {
      const input = await bodyJson(req);
      if (typeof input.accessToken !== "string" || input.accessToken.length < 20 || input.accessToken.length > 4096)
        return send(res,400,{error:"Pi access token required"},origin);
      let response;
      try {
        response = await fetch(APP_STUDIO_LOGIN_URL,{
          method:"POST",headers:{"content-type":"application/json",accept:"application/json"},
          body:JSON.stringify({accessToken:input.accessToken}),signal:AbortSignal.timeout(12000)
        });
      } catch { return send(res,502,{error:"تعذر الوصول إلى خدمة التحقق من Pi App Studio."},origin); }
      if ([400,401,403].includes(response.status)) return send(res,401,{error:"رفض App Studio رمز Pi. أعد تسجيل الدخول من Pi Browser."},origin);
      if (!response.ok) return send(res,502,{error:"App Studio verification failed",upstreamStatus:response.status},origin);
      let verified;
      try { verified = await response.json(); } catch { return send(res,502,{error:"Invalid App Studio response"},origin); }
      const user = verified?.user;
      if (typeof verified?.sessionToken !== "string" || !user || typeof user.uid !== "string" || typeof user.username !== "string" ||
          !user.uid.trim() || !user.username.trim() || user.uid.length > 256 || user.username.length > 64)
        return send(res,502,{error:"App Studio did not return a verified user identity"},origin);
      const identity = {uid:user.uid.trim(),username:user.username.trim()};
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
      const result = await pool.query(`SELECT t.id,t.name,t.status,t.starts_at,t.max_players,p.username AS organizer,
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
      return send(res,200,{profile:result.rows[0] || null,games:[]},origin);
    }
    if (req.method === "GET" && url.pathname === "/api/games") return send(res,200,{games:[]},origin);
    if (req.method === "POST" && url.pathname === "/api/tournaments") {
      const input = await bodyJson(req);
      const name = typeof input.name === "string" ? input.name.trim() : "";
      const maxPlayers = Number(input.maxPlayers);
      if (name.length < 3 || name.length > 100 || !Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 256)
        return send(res,400,{error:"اسم البطولة أو عدد اللاعبين غير صالح."},origin);
      const id = randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
      const created = await pool.query("INSERT INTO tournaments(id,name,max_players,organizer_uid) VALUES($1,$2,$3,$4) RETURNING id",[id,name,maxPlayers,session.uid]);
      await pool.query("INSERT INTO tournament_players(tournament_id,uid) VALUES($1,$2)",[id,session.uid]);
      return send(res,201,{id:created.rows[0].id},origin);
    }
    const joinMatch = url.pathname.match(/^\\/api\\/tournaments\\/([A-Z0-9]{12})\\/join$/i);
    if (req.method === "POST" && joinMatch) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const found = await client.query("SELECT max_players,status FROM tournaments WHERE id=$1 FOR UPDATE",[joinMatch[1].toUpperCase()]);
        if (!found.rowCount) { await client.query("ROLLBACK"); return send(res,404,{error:"البطولة غير موجودة."},origin); }
        if (found.rows[0].status !== "registration") { await client.query("ROLLBACK"); return send(res,409,{error:"التسجيل في هذه البطولة مغلق."},origin); }
        const count = await client.query("SELECT COUNT(*)::int AS n FROM tournament_players WHERE tournament_id=$1",[joinMatch[1].toUpperCase()]);
        if (count.rows[0].n >= found.rows[0].max_players) { await client.query("ROLLBACK"); return send(res,409,{error:"اكتمل عدد المشاركين."},origin); }
        await client.query("INSERT INTO tournament_players(tournament_id,uid) VALUES($1,$2) ON CONFLICT DO NOTHING",[joinMatch[1].toUpperCase(),session.uid]);
        await client.query("COMMIT");
        return send(res,200,{joined:true},origin);
      } catch (error) { await client.query("ROLLBACK"); throw error; }
      finally { client.release(); }
    }
    if (url.pathname.startsWith("/api/rooms") || url.pathname.startsWith("/api/matchmaking"))
      return send(res,501,{error:"Multiplayer service migration is in progress; Cloudflare remains the active multiplayer backend until Railway WebSocket rooms pass tests."},origin);
    return send(res,404,{error:"Not found"},origin);
  } catch (error) {
    const status = Number(error?.status) || 500;
    if (status >= 500) console.error("API request failed:", error);
    return send(res,status,{error:status === 500 ? "Internal server error" : error.message},origin);
  }
});
server.listen(PORT,"0.0.0.0",async()=>{
  console.log("Pi Chess Railway API listening on",PORT);
  try { await initDb(); console.log("PostgreSQL schema ready"); }
  catch (error) { console.error("PostgreSQL initialization failed:",error); }
});
process.on("SIGTERM",async()=>{server.close();await pool?.end();process.exit(0);});

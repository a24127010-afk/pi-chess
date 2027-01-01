# Pi Chess World — Cloudflare deployment

## Required configuration

1. Create a Cloudflare Worker deployment environment for `server/`.
2. For the Railway API, set `ALLOWED_ORIGINS` to a comma-separated list of exact browser origins (scheme + host only), for example `https://pichess-world.up.railway.app,https://your-approved-pi-sandbox-origin`. Do not use wildcards, paths, or trailing subpaths. The API and WebSocket upgrade now reject browser origins that are not an exact member of this allowlist. `ALLOWED_ORIGIN` remains supported as a single-origin compatibility setting. For the Cloudflare Worker, keep its existing exact `ALLOWED_ORIGIN` setting.
3. For local development, copy `server/.dev.vars.example` to `server/.dev.vars` and replace the session secret. Use `http://localhost:5173` as the local allowed origin.
4. Install the worker dependencies:

   ```sh
   cd server
   npm install
   ```

5. Generate a high-entropy session signing secret and store it as a Cloudflare secret. Never commit it:

   ```sh
   openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET
   ```

6. Validate and deploy:

   ```sh
   npm run typecheck
   npx wrangler deploy
   ```

7. Set the frontend build variable `VITE_CHESS_API_URL` to the deployed Worker origin, for example `https://pi-chess-world-api.<your-subdomain>.workers.dev`, then rebuild and deploy the frontend.

## Global database setup (required for rankings, profiles, ELO, and tournaments)

1. Create a D1 database:

   ```sh
   npm run db:create
   ```

2. Copy the returned database ID into `server/wrangler.toml`, then uncomment the `[[d1_databases]]` block and keep `binding = "DB"`.
3. Apply the schema:

   ```sh
   npm run db:migrate:remote
   ```

4. Redeploy the Worker after adding the D1 binding.

The migration creates Pioneer profiles, rating/statistics, completed-game records, idempotent rating events, and free tournament registration. ELO uses a K=32 update and is applied once per completed game. Rating-aware quick matchmaking, the leaderboard, player profiles, and tournament registration become available after D1 is connected. Matchmaking starts with a 150-point rating window and expands while players wait.

## Pi Developer configuration

- Load the official Pi SDK from `https://sdk.minepi.com/pi-sdk.js` (already included in the frontend).
- Configure the Pi app in the Developer Portal and use its Sandbox URL for development.
- The frontend requests only the `username` scope.
- The Worker verifies every access token with `GET https://api.minepi.com/v2/me`. The browser-provided UID is never trusted.
- The Worker signs a one-hour application session with `SESSION_SECRET`. Online room creation and WebSocket connections require that signed session.

## Current release boundaries

- Online rooms support two authenticated Pi users and server-side legal-move validation. Rating-aware global quick matchmaking is backed by a singleton Durable Object and requires D1 player ratings.
- Stockfish runs in the browser; no server-side engine analysis is performed.
- Pi payments, wagering, paid entry, and cash prizes are disabled. Free tournament registration is supported; bracket generation and tournament rounds are not yet implemented.
- Room state is temporary Durable Object storage and expires after 24 hours. Completed game summaries and ELO updates are persisted in D1 when the database binding is enabled.
- Configure production origins and secrets before exposing the Worker publicly.


## Railway origin security update

- Configure `ALLOWED_ORIGINS` on the Railway API service before testing browser sign-in, room creation, or WebSocket play.
- Add each explicitly approved Pi Browser/Sandbox web origin separately. Never use `*`.
- Requests without an `Origin` header are not CORS-enabled; WebSocket upgrades require an exact allowed `Origin`.
- CI runs `server/origin-policy.test.mjs` to verify exact matching and fail-closed behavior.

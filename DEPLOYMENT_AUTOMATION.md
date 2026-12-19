# PiChess deployment preparation

## Frontend — Railway or Vercel

The repository root is the React/Vite frontend.

### Railway frontend service
Import `a24127010-afk/pi-chess` from GitHub and configure the service:
- Root directory: `/` (repository root)
- Build command: `npm run build`
- Start command: `npm run start`
- Health check path: `/`
- Add the public variable `VITE_CHESS_API_URL` with the currently deployed API origin: `https://pi-chess-world-api.a24127010.workers.dev`
- Set `VITE_PI_SANDBOX` to the value appropriate for the Pi environment being tested.

The root `railway.json` and `scripts/serve-dist.mjs` provide the build/start configuration and an HTTP static server that binds to Railway's injected `PORT` and supports SPA route fallback. The frontend build downloads the Stockfish engine via the existing `prebuild` script.

### Vercel frontend service
- Framework preset: Vite
- Root directory: `/`
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`

The root `vercel.json` records these settings.

## Backend — still on Cloudflare

The existing `server/` is a Cloudflare Worker, not a Railway-ready Node service. It depends on Cloudflare Durable Objects for room state and matchmaking, and D1 for database access. The Railway configuration in this repository deploys **the frontend only**; it does not deploy or migrate the API.

Keep the current API origin configured in `VITE_CHESS_API_URL` until a separate Node/WebSocket/PostgreSQL migration is implemented and tested. Do not set Railway's root directory to `server/` or try to run the Worker unchanged.

A complete backend migration must replace:
- Worker request/runtime entry point with a supported Node HTTP server.
- Durable Object room coordination and matchmaking with persistent, concurrency-safe realtime services.
- D1 data access and SQL dialect with PostgreSQL migrations and a reviewed backup/restore plan.

## Private configuration and security

- `VITE_CHESS_API_URL` and `VITE_PI_SANDBOX` are public frontend build variables, not secrets.
- `SESSION_SECRET` belongs only in the backend host's secret manager.
- `ALLOWED_ORIGIN` must be the exact deployed frontend origin on the backend.
- `PI_API_KEY` is server-only and must remain unset while Pi payments are disabled.
- Never commit secrets or put them in any `VITE_*` variable.

## Safe rollout

1. Deploy the Railway frontend while leaving Cloudflare API, D1, Durable Objects, Pi Developer Portal registration, app wallet, and network unchanged.
2. Confirm the Railway frontend health check and load the app.
3. Verify Pi sign-in and API calls against the existing Cloudflare API. Configure the Cloudflare `ALLOWED_ORIGIN` only after the final Railway frontend domain is known.
4. Implement and test the backend migration separately, including multiplayer, matchmaking, reconnects, ratings, and Pi authentication.
5. Switch the API only after the migrated backend passes tests and data backup/restore has been verified.

This is a frontend deployment preparation, not a claim that Railway or Pi production deployment has already completed.

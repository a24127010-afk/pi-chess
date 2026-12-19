# PiChess deployment automation preparation

## Frontend — Vercel

The repository root is the Vite frontend. Import this repository into Vercel with:
- Framework preset: Vite
- Root directory: `/`
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`

The root `vercel.json` records these build settings. After the one-time GitHub authorization and project import, Vercel can build and deploy pushes to the selected production branch automatically.

Set `VITE_CHESS_API_URL` in Vercel to the public API origin. This value is a public frontend configuration value, not a secret. Keep `VITE_PI_SANDBOX` appropriate to the Pi environment being tested.

## Backend — migration required before Railway

The existing `server/` is a Cloudflare Worker, not a Railway-ready Node service. It depends on Cloudflare Durable Objects (room state and matchmaking) and D1 (SQLite-compatible database). Do not point Railway at `server/` and assume it will run unchanged.

A Railway migration must first replace:
- Worker request/runtime entry point with a supported Node HTTP server.
- Durable Object room coordination and matchmaking with a persistent, horizontally safe realtime service.
- D1 data access and SQL dialect with a selected Railway database, with reviewed migrations and backup/restore plan.

Then configure Railway's service root/build/start commands and private environment variables in Railway's dashboard. Never commit secret values or copy them into client-side `VITE_*` variables.

## Required private configuration

- `SESSION_SECRET`: generate a new high-entropy value in the hosting provider's secret manager.
- `ALLOWED_ORIGIN`: exact deployed frontend origin.
- `PI_API_KEY`: only if server-side Pi payments are enabled; keep payments disabled until the migrated backend is verified.
- Database connection string: only after the replacement database is provisioned and migrations are reviewed.

These values cannot safely be inferred from source code or transferred from Cloudflare automatically without authorized access. Do not paste secrets into GitHub files, commits, issues, or chat.

## Safe rollout

1. Keep the current Cloudflare deployment and database untouched.
2. Import the frontend into Vercel and verify build, Pi sign-in, and browser routing.
3. Implement and test the Railway backend migration separately.
4. Back up and migrate data only after schema compatibility is confirmed.
5. Test multiplayer, matchmaking, reconnects, ratings, and Pi authentication.
6. Switch the app URL only after all checks pass. Keep rollback to Cloudflare available.

This preparation does not change the Pi Developer Portal registration, app wallet, or network.

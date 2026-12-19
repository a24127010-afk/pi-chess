# Pi Chess World

A bilingual Arabic/English chess platform built with React, TypeScript, chess.js, and Stockfish. The active production stack is hosted on Railway.

## Production services

- Frontend: https://pi-chess-production.up.railway.app
- Railway API and WebSocket endpoint: https://pi-chess-api-production.up.railway.app
- API health check: https://pi-chess-api-production.up.railway.app/health
- Pi Sandbox: https://sandbox.minepi.com/mobile-app-ui/app/pichess-sg8y

The frontend is built from the repository root. The API service starts with `node server/railway.mjs` and uses the Railway PostgreSQL connection.

## Local development

1. Use Node.js 22.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env.local` and set `VITE_CHESS_API_URL` to the API origin.
4. Start the frontend: `npm run dev`.
5. Run checks: `npm test` and `npm run build`.

The Railway API requires these service variables (keep secret values in Railway only):

- `DATABASE_URL`: Railway PostgreSQL connection reference.
- `SESSION_SECRET`: high-entropy secret of at least 32 characters.
- `ALLOWED_ORIGIN`: exact frontend origin, including scheme; do not use a wildcard.

The frontend requires the build variable `VITE_CHESS_API_URL`, set to the Railway API origin without a trailing slash.

## Pi authentication

The browser loads the official Pi SDK from `https://sdk.minepi.com/pi-sdk.js` and requests the `username` scope. The frontend sends the Pi access token to `POST /api/auth/pi`. The Railway API performs the App Studio token exchange server-side and trusts only the verified identity returned by App Studio. It then issues a short-lived, signed application session.

Never store the Pi access token in local storage, expose server secrets in frontend variables, or trust a UID/username supplied by the browser.

## Online play and player records

- Legal chess moves are validated on the server using chess.js.
- Room state and move history are persisted in PostgreSQL.
- Completed games and resignations update player statistics and Elo ratings in one database transaction.
- Matchmaking queue admission is serialized to avoid simultaneous-join races.
- The player profile and recent-games endpoints read the persisted results.
- Stockfish runs in the browser for local play and training.

## Payments and release boundaries

Pi payments are intentionally disabled in this release. No Pi is charged, no wagering is enabled, and paid tournament entry must not be advertised as available. The visible payment panel explains this limitation.

The Cloudflare Worker under `server/src` is a separate legacy/optional implementation. Railway is the active production backend for the published Railway URLs above. Do not change Pi Developer Portal URLs or App Studio registration without an explicit release decision.

## Quality checks

GitHub Actions runs frontend tests/build, Railway API JavaScript syntax checks, and the optional Cloudflare Worker typecheck/migration validation.

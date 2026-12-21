# Pi Chess World

A bilingual Arabic/English chess platform built with React, TypeScript, chess.js, and Stockfish. The active production stack is hosted on Railway.

## Production services

- Frontend: https://pichess-world.up.railway.app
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

The browser loads the official Pi SDK from `https://sdk.minepi.com/pi-sdk.js` and requests the `username` scope. The current Pi Sign-In callback is `/signin/callback` on the frontend origin; set `VITE_PI_OAUTH_REDIRECT_URI` only when the exact same URI is registered for the Pi OAuth client. The frontend sends the returned access token to `POST /api/auth/pi-signin`. The Railway API verifies it directly with Pi's `/v2/me` endpoint and then issues a short-lived, signed application session. The separate `/api/auth/pi` App Studio exchange endpoint remains available for the App Studio authentication flow.

Never store the Pi access token in local storage, expose server secrets in frontend variables, or trust a UID/username supplied by the browser.

## Online play and player records

- Legal chess moves are validated on the server using chess.js.
- Room state and move history are persisted in PostgreSQL.
- Completed games and resignations update player statistics and Elo ratings in one database transaction.
- Matchmaking queue admission is serialized to avoid simultaneous-join races.
- The player profile and recent-games endpoints read the persisted results.
- Stockfish runs in the browser for local play and training.

## Payments and release boundaries

User-facing purchases remain disabled in release 1.0.0. A separate, server-only Pi Testnet App-to-User verification route has been added solely to support the Developer Portal's five-unique-recipient Testnet requirement. It is disabled unless the API service has all four server variables configured: `PI_A2U_NETWORK=testnet`, `PI_API_KEY`, `PI_APP_WALLET_SECRET`, and a high-entropy `PI_A2U_ADMIN_TOKEN` (at least 32 characters).

The route is `POST /api/admin/testnet/a2u`, accepts an already authenticated PICHESS player's Pi UID, and sends a fixed 0.01 Pi Testnet payout. It permits no more than five unique recipients and records payment IDs and transaction IDs to prevent accidental duplicate payouts. Operators must verify each recipient has knowingly signed in to PICHESS and consented to the relevant Pi wallet access before sending. Never expose the app wallet Secret Seed, Server API Key, or admin token to the frontend, GitHub, logs, or chat. Configure secrets only on the Railway API service. A payout error is locked for reconciliation; do not retry it blindly.

This Testnet verification tooling does not enable Mainnet payments, public withdrawals, wagering, or paid tournament entry. The Mainnet App Wallet application remains a separate step and must not be submitted until the Developer Portal shows an eligible connected wallet and the Testnet requirement is met.

The Cloudflare Worker under `server/src` is a separate legacy/optional implementation. Railway is the active production backend for the published Railway URLs above. Do not change Pi Developer Portal URLs or App Studio registration without an explicit release decision.

## Quality checks

GitHub Actions runs frontend tests/build, Railway API JavaScript syntax checks, and the optional Cloudflare Worker typecheck/migration validation.

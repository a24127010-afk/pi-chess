# Pi Chess World — Cloudflare deployment

## Required configuration

1. Create a Cloudflare Worker deployment environment for `server/`.
2. Set `ALLOWED_ORIGIN` in `server/wrangler.toml` to the exact public frontend origin, including scheme and host. Do not use a wildcard.
3. Install the worker dependencies:

   ```sh
   cd server
   npm install
   ```

4. Generate a high-entropy session signing secret and store it as a Cloudflare secret. Never commit it:

   ```sh
   openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET
   ```

5. Validate and deploy:

   ```sh
   npm run typecheck
   npx wrangler deploy
   ```

6. Set the frontend build variable `VITE_CHESS_API_URL` to the deployed Worker origin, for example `https://pi-chess-multiplayer.<your-subdomain>.workers.dev`, then rebuild and deploy the frontend.

## Pi Developer configuration

- Load the official Pi SDK from `https://sdk.minepi.com/pi-sdk.js` (already included in the frontend).
- Configure the Pi app in the Developer Portal and use its Sandbox URL for development.
- The frontend requests only the `username` scope.
- The Worker verifies every access token with `GET https://api.minepi.com/v2/me`. The browser-provided UID is never trusted.
- The Worker signs a one-hour application session with `SESSION_SECRET`. Online room creation and WebSocket connections require that signed session.

## Current release boundaries

- Online rooms support two authenticated Pi users and server-side legal-move validation.
- Stockfish runs in the browser; no server-side engine analysis is performed.
- No Pi payments, wagering, paid entry, cash prizes, matchmaking rating, persistent player profile, or tournament prize pool is enabled.
- Room state is temporary Durable Object storage and expires after 24 hours.
- Configure production origins and secrets before exposing the Worker publicly.

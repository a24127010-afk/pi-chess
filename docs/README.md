# Pi Chess World — GitHub Pages preview

This is an optional static preview stored in `docs/`. It does not replace the production Vite/React app at the repository root, Railway deployment, Pi App Studio URL, Worker API, or production configuration.

## Enable GitHub Pages
1. Open repository **Settings → Pages**.
2. Choose **Deploy from a branch**.
3. Select branch `integrate/pi-chess-world-pages` and folder `/docs` for preview, or merge this branch into `main` first and select `main` / `/docs`.
4. Save and wait for GitHub Pages to publish.

## Preview scope
- Mobile-first single-screen navigation, RTL/LTR layout direction toggle (the preview's labels remain English), interactive legal chess board using chess.js, local heuristic AI, FEN loader, profile and empty states.
- Pi SDK sign-in is initiated only in Pi Browser. A returned SDK session is **not** presented as server-verified.
- Static preview does not provide real-time multiplayer, verified rankings, live tournaments, secure Pi payments, or backend token verification. Those remain part of the existing production app/backend.

The root project remains the production application and is not overwritten by this preview.

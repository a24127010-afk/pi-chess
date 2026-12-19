# pi-chess
Bilingual online chess platform powered by Stockfish and Cloudflare.


## Pi payments setup

PiChess uses Pi-only payments. The backend verifies payment ownership, amount, approval and transaction completion through the Pi Platform API before granting membership.

Configure these values in Cloudflare Worker settings (never commit secrets):
- `PI_API_KEY` — secret Pi Platform API key.
- `PREMIUM_MONTHLY_PI` — monthly premium membership price, in Pi.
- `TOURNAMENT_ENTRY_PI` — entry price for paid tournaments, in Pi.
- `SESSION_SECRET` — existing server session signing secret (at least 32 characters).

Configure the matching frontend build variable:
- `VITE_PREMIUM_MONTHLY_PI` — must exactly match `PREMIUM_MONTHLY_PI`.

The D1 migration `0002_pi_payments.sql` must be applied after `0001_global_platform.sql` before enabling payments. Payment checkout stays unavailable until the server API key and matching price are configured. Never place `PI_API_KEY` in frontend variables or GitHub source files.

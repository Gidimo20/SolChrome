# SolChrome

Read-only Solana market research: prices, arbitrage estimates, large trades, token risk.

## Rules that must hold
- Never show an estimate built from stale data. Order books and quotes are not cached.
- Never compare a token with a different token: match exchange listings by CoinGecko coin ID.
- Missing data is never shown as safe or as zero.
- The app does not connect wallets, hold funds or place trades.
- Do not read or print `.env*` values.

## Checks
`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:e2e`. CI runs all five.

## Layout
`lib/` pure logic with tests · `app/api/` server routes · `app/(dash)/` app pages · `components/`.
See `docs/` for API behaviour, limitations and the threat model.

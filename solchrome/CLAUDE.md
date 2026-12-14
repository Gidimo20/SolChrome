# SolChrome

Solana market research with optional in-wallet trading: prices, DEX-to-DEX arbitrage estimates, large trades, token risk.

## Rules that must hold
- Arbitrage compares Solana decentralized exchanges only. No centralized exchange data or keys.
- Never show an estimate built from stale data. Quotes are not cached.
- Never compare a token with a different token: match by mint address, never by ticker.
- Missing data is never shown as safe or as zero.
- Connecting a wallet reads its public address. The only signature ever requested is a trade the visitor started with “Make this trade”. Never request a message signature.
- A trade is one transaction: the buy and the sell both happen or neither does, and the chain must enforce that the sale covers the purchase, network cost and minimum profit. Never split it.
- The server holds no keys and sends nothing. The app never holds funds or trades on its own.
- A wallet value counts only tokens whose pools could absorb the holding.
- Do not read or print `.env*` values.

## Checks
`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:e2e`. CI runs all five.

## Layout
`lib/` pure logic with tests · `app/api/` server routes · `app/(dash)/` app pages · `components/`.
See `docs/` for API behaviour, limitations and the threat model.

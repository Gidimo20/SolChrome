# SolChrome

**Find Arbitrage. Follow Whales. Trade Smarter.**

SolChrome is a Solana market-intelligence web application for traders who want a clearer view of fragmented DEX liquidity. It brings CoinGecko market data, indicative cross-venue spreads, large configured-wallet transfers, token-risk reports, Jupiter swap execution and a shared market chat into one dashboard.

> Built for the CoinGecko × Superteam Long Tail Hackathon — Trading and Financial Markets track.

## What it does

| Module | Purpose | Integration |
|---|---|---|
| **G — DEX Comparison** | Compare the highest-liquidity pool price across Solana DEX venues | DexScreener |
| **M — Arbitrage Scanner** | Highlight indicative buy-low / sell-high spot spreads | Derived from indexed pool prices |
| **J — Whale Alerts** | Surface large SOL transfers from configured wallets | Helius Enhanced Transactions |
| **Swap** | Request a route, connect a wallet, sign and execute a swap | Jupiter Swap API V2 |
| **Token Safety** | Inspect token risk indicators and authorities | RugCheck |
| **Market Overview** | SOL/USD reference price and 24-hour history | CoinGecko |
| **Trending Assets + Market Briefings** | CoinGecko trending search and external RSS headlines | CoinGecko + RSS |
| **Community Chat** | Share market commentary and react to messages | Supabase |

## Important accuracy notes

- A displayed DEX spread is an **indicative spot-price difference**, not guaranteed arbitrage or net profit. The current scanner does not deduct all pool fees, price impact, slippage, priority fees or transaction costs.
- Jupiter is a swap aggregator, not a standalone liquidity pool. Its quote is shown separately from pool comparisons.
- Whale Alerts currently monitors addresses explicitly configured by the operator. A large SOL transfer is not automatically a token buy or sell.
- RugCheck results are risk indicators, not a guarantee that a token is safe.
- Swaps are only executed after the user reviews the order and signs it in their own wallet. SolChrome does not store wallet private keys.

## Run the app

The Next.js application lives in [`solchrome/`](./solchrome).

```bash
cd solchrome
npm install
cp .env.example .env.local
npm run dev
```

Use Node.js 20.9 or later. Run `npm run typecheck` and `npm run build` before deployment.

## API credentials

Set these in `solchrome/.env.local` locally or in your hosting provider's secret manager:

| Variable | Used for |
|---|---|
| `COINGECKO_PRO_API_KEY` | Primary CoinGecko Pro API authentication |
| `COINGECKO_DEMO_API_KEY` | Primary CoinGecko Demo API authentication |
| `HELIUS_API_KEY` | Enhanced transaction history |
| `HELIUS_WHALE_WALLETS` | Comma-separated monitored Solana wallet addresses |
| `WHALE_MIN_USD` | Minimum estimated gross SOL transfer value (default: 10,000) |
| `JUPITER_API_KEY` | Jupiter swap order execution |
| `SUPABASE_URL` | Shared community chat |
| `SUPABASE_ANON_KEY` | Public shared chat and reactions |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only news bot publishing; never expose to the browser |

Configure either the CoinGecko Pro or Demo key. If both are present, Pro takes precedence. CoinGecko remains the primary source; a missing key may fall back to its public endpoint with stricter limits. DexScreener and RugCheck are supporting integrations and do not replace CoinGecko market data.

Never commit real API credentials or expose server-only keys in client-side code.

## Project structure

- `solchrome/app/` — Next.js pages and server API routes
- `solchrome/components/` — dashboard and feature components
- `solchrome/lib/` — provider and shared utility helpers
- `.github/workflows/solchrome-ci.yml` — TypeScript and production-build checks

See [the application README](./solchrome/README.md) for API routes, setup details, provider behavior and the production checklist.

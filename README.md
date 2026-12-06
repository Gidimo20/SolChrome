# SolChrome

**Find Arbitrage. Follow Whales. Trade Smarter.**

SolChrome is a Solana market-intelligence web application for traders who want a clearer view of fragmented DEX liquidity. It brings token market prices, indicative cross-venue spreads, large configured-wallet transfers, token-risk reports and Jupiter swap execution into one dashboard.

> Built for the CoinGecko × Superteam Long Tail Hackathon — Trading and Financial Markets track.

## What it does

| Module | Purpose | Integration |
|---|---|---|
| **G — DEX Comparison** | Compare the highest-liquidity pool price across Solana DEX venues | Birdeye Markets with DexScreener fallback |
| **M — Arbitrage Scanner** | Highlight indicative buy-low / sell-high spot spreads | Derived from indexed pool prices |
| **J — Whale Alerts** | Surface large SOL transfers from configured wallets | Helius Enhanced Transactions |
| **Swap** | Request a route, connect a wallet, sign and execute a swap | Jupiter Swap API V2 |
| **Token Safety** | Inspect token risk indicators and authorities | RugCheck |
| **Market Overview** | SOL/USD reference price and 24-hour history | Birdeye with CoinGecko fallback |
| **Trending Assets** | View trending search assets | CoinGecko |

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
| `BIRDEYE_API_KEY` | SOL price and token price history |
| `COINGECKO_PRO_API_KEY` | CoinGecko Pro fallback and trending data (optional) |
| `HELIUS_API_KEY` | Enhanced transaction history |
| `HELIUS_WHALE_WALLETS` | Comma-separated monitored Solana wallet addresses |
| `WHALE_MIN_USD` | Minimum estimated gross SOL transfer value (default: 10,000) |
| `JUPITER_API_KEY` | Jupiter swap order execution; recommended for quote rate limits too |

DexScreener and RugCheck endpoints are currently used without API keys. Never commit real API credentials.

## Project structure

- `solchrome/app/` — Next.js pages and server API routes
- `solchrome/components/` — dashboard and feature components
- `solchrome/lib/` — provider and shared utility helpers
- `.github/workflows/solchrome-ci.yml` — TypeScript and production-build checks

See [the application README](./solchrome/README.md) for API routes, setup details, provider behavior and the production checklist.

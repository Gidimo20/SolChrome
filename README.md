# SolChrome

**Discover Solana assets. Compare markets. Monitor arbitrage conditions.**

SolChrome is a Solana multi-asset market-discovery and arbitrage-analysis dashboard. It combines CoinGecko asset discovery and market intelligence, Solana DEX pool data, Jupiter route quotes, and centralized-exchange order-book snapshots to help users investigate price differences across venues.

The application is designed for research and market monitoring. It does not promise risk-free profit, guarantee that displayed opportunities can be executed, or trade automatically.

## What the current build includes

| Module | What it does |
|---|---|
| **Solana token search** | Search indexed Solana assets by token name, ticker, or mint address. |
| **Tokenized stocks and RWAs** | Discover issuer-specific Solana mints from CoinGecko's RWA catalogue where explicit Solana contract mappings are available. |
| **Market and venue comparison** | Review indexed Solana pool data and supported CEX market tickers for a selected asset. |
| **CEX order-book analysis** | Fetch public order-book snapshots from Binance, OKX, Bybit, Coinbase, Gate.io, and KuCoin where a matching market is available. |
| **Depth-based CEX estimates** | Simulate a selected trade size across visible asks and bids on different exchanges. |
| **Jupiter DEX↔CEX estimates** | Compare Jupiter swap-route quotes with CEX order-book depth in both directions when token metadata and routes are available. |
| **Selected-asset monitor** | Periodically refresh estimates for the selected asset and flag changes against a configurable net-profit threshold. |
| **Five-asset watchlist** | Monitor up to five user-selected assets with configurable trade size, scan interval, and threshold. |
| **Market-wide opportunity radar** | Discover a bounded set of CoinGecko-led Solana candidates and analyze qualifying assets using the existing market estimators. |
| **Binance network verification** | Check whether a token mint matches a Binance Solana network contract mapping, when optional read-only credentials are configured. |
| **DEX comparison and spread scanner** | Compare indexed Solana DEX pools and show indicative spot-price differences. |
| **Whale alerts** | Identify indexed Solana pool buys of at least $100,000 and enrich buyer wallets with Helius identity labels where available. |
| **Token safety** | Display available RugCheck risk indicators and authority information. |
| **Market overview and community** | Show Solana-only trending pool assets, one-second automatic SOL price polling, and member-only shared chat when configured. |
| **Contract address scanner** | Keep the Tools workspace focused on scanning Solana token mints with RugCheck risk indicators. |

## Data providers and responsibilities

| Provider | Responsibility |
|---|---|
| **CoinGecko** | Primary asset discovery, RWA catalogue, market data, trending assets, indexed Solana pools, and indexed CEX tickers. |
| **Jupiter** | Optional Solana DEX route quotes for market analysis; no swap form or transaction execution flow. |
| **Binance, OKX, Bybit, Coinbase, Gate.io, KuCoin** | Public CEX order-book snapshots for supported spot markets. |
| **DexScreener** | Supporting indexed Solana DEX pair data for the DEX comparison module. |
| **Helius** | Identity labels and tags for wallets detected in indexed large-buy trades. |
| **RugCheck** | Token risk reports and authority indicators. |
| **Supabase** | Shared community chat and reactions. |

CoinGecko is the primary discovery and market-intelligence provider. Jupiter is used for Solana swap-route quotes, while direct public exchange APIs provide order-book snapshots. SolChrome combines these independent data sources; it does not operate as an exchange or a full-chain mint crawler.

## How the arbitrage estimates should be interpreted

SolChrome provides several levels of market comparison:

- **Indicative spot spread:** compares indexed market or pool prices. It is not an executable quote.
- **CEX order-book depth estimate:** simulates buying through visible asks and selling through visible bids for a selected notional.
- **Jupiter DEX↔CEX estimate:** uses a Jupiter route quote on the Solana leg and a CEX order-book snapshot on the exchange leg.
- **Net estimate:** only calculated when the configured CEX taker-fee assumption is available. Without it, the app labels results as gross or net-profit unverified.

Even depth-based estimates are not guaranteed fills. Provider snapshots may be cached or captured at different times. Estimates may exclude or incompletely account for transfer and withdrawal costs, deposit eligibility, network delays, wallet and priority fees, taxes, exchange-specific fee tiers, latency, price movement, and partial fills. Stablecoin quote assets are treated as USD-equivalent for comparison.

The opportunity radar checks a bounded set of trending and RWA-derived candidates with indexed Solana pool data. It is not a complete scan of every Solana mint. The watchlist is user-curated and currently holds up to five assets in the browser session.

The market analysis features do not execute trades or submit transactions.

## Run locally

The Next.js application lives in [`solchrome/`](./solchrome).

Requirements: Node.js 20.9 or later.

```bash
cd solchrome
npm install
cp .env.example .env.local
npm run dev
```

Useful validation commands:

```bash
npm test
npm run typecheck
npm run build
```

## Environment configuration

Add credentials to `solchrome/.env.local` for local development or to your hosting provider's secret manager.

| Variable | Purpose |
|---|---|
| `COINGECKO_PRO_API_KEY` | Optional CoinGecko Pro authentication; takes precedence over Demo. |
| `COINGECKO_DEMO_API_KEY` | Optional CoinGecko Demo authentication. |
| `JUPITER_API_KEY` | Optional authenticated Jupiter route quotes for DEX↔CEX market analysis. |
| `BINANCE_API_KEY` | Optional server-side Binance read access for Solana network verification. |
| `BINANCE_API_SECRET` | Optional server-side Binance signing secret for network verification. |
| `SOLCHROME_CEX_TAKER_FEE_BPS` | Assumed CEX taker fee in basis points per side (for example, `10` means 0.10%). Configure only an accurate fee assumption; leave blank for gross-only estimates. |
| `HELIUS_API_KEY` | Optional Helius Wallet API access for whale-wallet identity enrichment. |
| `WHALE_MIN_USD` | Whale-buy threshold; defaults to $100,000 and cannot be set lower. |
| `SUPABASE_URL` | Supabase project URL for community chat. |
| `SUPABASE_ANON_KEY` | Supabase public/anon key for chat and reactions. |

CoinGecko credentials are recommended for reliable use within the provider's plan limits. Public endpoints may be attempted when no key is configured, subject to stricter limits. Binance credentials are optional and should be restricted to read-only access: do not enable trading or withdrawal permissions. Public CEX order-book endpoints do not require exchange API keys.

Never commit real credentials or expose server-only secrets through a `NEXT_PUBLIC_` variable.

## Repository structure

- `solchrome/app/` — Next.js pages and server API routes.
- `solchrome/components/` — dashboard, discovery, monitoring, and analysis components.
- `solchrome/lib/` — shared provider and utility modules.
- `.github/workflows/solchrome-ci.yml` — automated unit-test, TypeScript, and production-build checks.

See the [application README](./solchrome/README.md) for detailed endpoint behavior, provider handling, feature limitations, and the production checklist.

## Current limitations and production considerations

- Discovery is bounded by CoinGecko's indexed assets, trending data, RWA catalogue, and available Solana pool mappings; it is not an exhaustive on-chain token crawler.
- Trending assets come from CoinGecko's Solana trending pools. Multichain assets require a Solana mint and pool; recognized wrapped assets require a matching CoinGecko asset ID and at least $5 million in pool liquidity.
- Whale alerts cover recent buys in a bounded set of high-liquidity indexed pools, not every Solana token or transaction. Helius identity labels are incomplete and do not establish a wallet owner's real-world identity.
- Not every asset has a supported CEX market, order book, CoinGecko token ID, or usable Jupiter route.
- The selected-asset monitor, watchlist, and market radar use periodic polling rather than synchronized WebSocket market feeds.
- Browser watchlist state is not a persistent server-side portfolio.
- A CoinGecko ticker or CEX order book does not establish that a particular token can be deposited or withdrawn through Solana. Binance network verification is a separate check and is only available when configured.
- Tokenized stocks and other RWAs are issuer-specific token representations; they should not be assumed to confer direct ownership of an underlying security.
- Token-risk reports are indicators, not guarantees of safety.
- Public API endpoints should be protected with suitable rate limiting, monitoring, and operational controls before unrestricted production exposure.

## Disclaimer

SolChrome is experimental market research software. It is not financial, investment, legal, or tax advice. Market data and estimates can be incomplete, delayed, or unavailable. Always independently verify token identity, venue support, fees, liquidity, transfer eligibility, and transaction details before taking action. Trading digital assets involves substantial risk.

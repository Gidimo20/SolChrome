# SolChrome

**Find Arbitrage. Follow Whales. Trade Smarter.**

SolChrome is a Solana market-intelligence dashboard for asset discovery, DEX/CEX market comparison, large-buy monitoring, token contract risk checks, and community research.

## Core architecture

- **CoinGecko is the primary market-data and discovery API.** It supplies asset metadata, CEX market discovery, Solana on-chain pool/trade data through GeckoTerminal, and reference prices.
- Direct CEX APIs provide venue-specific order books for spread validation.
- Jupiter supplies route quotes for DEX↔CEX market analysis; there is no user-facing swap form or wallet execution flow.
- Helius enriches detected whale wallets with identity labels and tags.
- RugCheck supplies Solana token risk reports.
- Supabase stores member chat posts and reactions.

## Stack

- Next.js App Router, React 19 and TypeScript
- Tailwind CSS and responsive dashboard UI
- CoinGecko API + GeckoTerminal Onchain endpoints
- DexScreener pair index and direct public CEX order-book endpoints
- Helius Wallet API
- Jupiter route quotes for market analysis
- RugCheck and Supabase

## Run locally

1. Install Node.js 20.9 or later.
2. Open the app directory: `cd solchrome`.
3. Install packages: `npm install`.
4. Copy `.env.example` to `.env.local` and add provider credentials.
5. Start the app: `npm run dev`.
6. Run checks: `npm run typecheck` and `npm run build`.

## Environment variables

| Variable | Required for | Notes |
|---|---|---|
| `COINGECKO_PRO_API_KEY` | CoinGecko Pro | Preferred on a paid Pro plan; takes precedence over Demo |
| `COINGECKO_DEMO_API_KEY` | CoinGecko Demo | Demo-specific authentication header |
| `HELIUS_API_KEY` | Whale wallet enrichment | Server-side only. Helius Wallet identity lookup requires a paid Developer plan or above |
| `WHALE_MIN_USD` | Whale alert threshold | Defaults to $100,000; the current implementation enforces a $100,000 minimum |
| `JUPITER_API_KEY` | DEX↔CEX route estimates | Optional authenticated Jupiter route quotes used by market analysis; not used for a swap form or transaction execution |
| `SUPABASE_URL` | Community chat | Supabase project URL |
| `SUPABASE_ANON_KEY` | Community chat and reactions | Public/anon key, subject to the included row-level security policies |
| `BINANCE_API_KEY` / `BINANCE_API_SECRET` | Binance network checks only | Optional server-side read-only credentials; do not enable trading or withdrawal permissions |
| `SOLCHROME_CEX_TAKER_FEE_BPS` | Cross-exchange estimate | Optional assumed taker fee per side; blank means gross estimates only |

For shared chat, run `supabase-chat.sql` in the Supabase SQL editor. No news-bot service-role key is required. Keep real credentials in `.env.local` or your deployment provider's secret manager. Never commit secrets or expose API keys in client-side code.

## Features and current behavior

### Market overview and SOL price

- SOL/USD reference price comes from CoinGecko.
- The browser polls the price endpoint every **60 seconds**. The backend coalesces overlapping requests and caches the upstream price for the same interval.
- This automatic one-minute refresh is not a guarantee that CoinGecko publishes a new market tick every minute. CoinGecko REST cache/update cadence depends on endpoint and plan; use CoinGecko WebSocket access for true streaming updates.
- CoinGecko Pro credentials use `https://pro-api.coingecko.com/api/v3` and the `x-cg-pro-api-key` header. Demo credentials use `https://api.coingecko.com/api/v3` and `x-cg-demo-api-key`.

### Trending Solana assets

- `GET /api/trending` uses CoinGecko Onchain's Solana `trending_pools` endpoint, not CoinGecko's global trending search.
- The dashboard extracts the base and quote tokens from Solana pools, deduplicates by Solana mint, and requires at least $1 million in pool liquidity; recognized wrapped assets (WETH, WBTC, WBNB, WAVAX, WMATIC, WFTM, WLINK, WNEAR and WADA) must match a supported CoinGecko asset ID and have at least $5 million in pool liquidity.
- Multichain assets are included only when the asset has a Solana token mint and a qualifying Solana pool. Wrapped assets are included only when they appear in a qualifying deep Solana pool.
- The feed reflects CoinGecko/GeckoTerminal's indexed trending pools; it is not a complete list of every Solana token or every pool. The trending-pools endpoint has its own provider refresh cadence.

### DEX comparison and arbitrage analysis

- `GET /api/markets?mint=...` uses DexScreener's Solana pair index to compare indexed pools.
- `GET /api/asset-markets?coinId=...&mint=...` combines CoinGecko exchange tickers with direct CEX order-book snapshots and Jupiter route quotes where available.
- The system supports multiple CEX market-data sources and Solana DEX market discovery. CEX book snapshots and DEX pool prices are not guaranteed executable fills.
- Gross spreads are not net profit. Estimates must account for fees, slippage, price impact, priority fees, transfer costs, latency, deposit/withdrawal availability, taxes and exchange-specific restrictions.
- SolChrome's arbitrage tools are analysis and monitoring features; they do not automatically execute trades.

### Whale alerts

- `GET /api/whales` uses CoinGecko Onchain / GeckoTerminal data to inspect recent trades from the top 12 Solana pools with at least $5 million in liquidity, ranked by 24-hour volume through CoinGecko's Solana-scoped Megafilter.
- Only trades classified as **buys** of any acquired token, including stablecoins and SOL, with an indexed USD value of at least **$100,000** are surfaced.
- When one or more pool trade feeds fail, the API reports the number of failed feeds so a partial scan is not presented as complete.
- Helius Wallet API batch identity enriches detected buyer addresses with known labels, categories and tags. Unknown wallets remain visible as shortened addresses.
- A Helius identity label is a public database label, not proof of a wallet owner's real-world identity. Wallet identity coverage is incomplete.
- **Coverage limitation:** this is a high-liquidity pool monitor, not a complete scan of every Solana pool or every transaction on the chain. For chain-wide coverage, SolChrome would need a dedicated Solana DEX transaction stream/indexer and program-level decoding.
- CoinGecko Onchain endpoints require an eligible paid API plan; the Megafilter endpoint is available on Analyst tier or above. Helius identity lookups require a paid Developer plan or above.

### Contract address scanner

- The CA Scanner workspace contains only the Solana contract-address scanner.
- `GET /api/rugcheck?mint=...` validates a Solana public key and retrieves the token report.
- Risk indicators are signals, not proof of safety. Always inspect the complete report and on-chain token state.

### Community chat

- The Community workspace contains member chat only.
- Members can post research, trading ideas and market theses, use tags, and react to messages.
- The automated news bot and its scheduled publishing endpoint have been removed. Historical bot posts are filtered out of the member chat view.

### Multi-asset discovery and exchange tickers

- `GET /api/assets` combines CoinGecko's Solana ecosystem category with explicit Solana platform mappings and selected tokenized RWAs.
- `GET /api/token-search?q=...` searches indexed Solana pools and CoinGecko's RWA index.
- `GET /api/asset-markets?coinId=...&mint=...` retrieves CoinGecko exchange tickers and direct public order-book snapshots for supported venues.
- CEX tickers do not prove that an exchange supports Solana-network deposits or withdrawals. Verify the exact asset and network before considering any transfer.

## API routes

- `GET /api/assets`
- `GET /api/token-search?q=...`
- `GET /api/binance-network?coin=...&mint=...`
- `GET /api/asset-markets?coinId=...&mint=...`
- `GET /api/price`
- `GET /api/chart?mint=...`
- `GET /api/health`
- `GET /api/markets?mint=...`
- `GET /api/rugcheck?mint=...`
- `GET /api/whales`
- `GET /api/trending`
- `GET|POST /api/chat`
- `POST /api/chat/reaction`

## Production checklist

- Configure one CoinGecko API key with access to the Onchain endpoints and Megafilter.
- Add `HELIUS_API_KEY` and use a paid Helius Wallet API plan for identity enrichment.
- Configure Supabase and run `supabase-chat.sql`.
- Set `SOLCHROME_CEX_TAKER_FEE_BPS` only when the actual taker-fee assumption is known.
- Run `npm run typecheck` and `npm run build`.
- Add rate limiting, request authentication, monitoring and provider-usage alerts before opening public endpoints to unrestricted traffic.

SolChrome is experimental market software, not financial advice and not a promise of trading profits.

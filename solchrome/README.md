# SolChrome

**Find Arbitrage. Follow Whales. Trade Smarter.**

SolChrome is a Solana market-intelligence dashboard for comparing DEX pool prices, identifying indicative cross-venue spreads, monitoring configured wallets, inspecting token risk and requesting Jupiter swap orders.

## Stack
- Next.js App Router, React 19 and TypeScript
- Tailwind CSS and custom responsive dashboard UI
- CoinGecko SOL price feed
- DexScreener Solana pair index for cross-DEX pool comparisons
- Helius Enhanced Transactions for configured wallet activity
- Jupiter Swap API V2 for quote/order and managed execution
- RugCheck token reports
- CoinGecko trending search
- CoinGecko/RSS 30-minute market briefings and shared community chat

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
| `COINGECKO_PRO_API_KEY` | CoinGecko Pro fallback and trending | Without it, the public CoinGecko price endpoint is used for SOL |
| `HELIUS_API_KEY` | Wallet activity | Server-side only |
| `HELIUS_WHALE_WALLETS` | Wallet activity | Comma-separated addresses to monitor; this is a configured watchlist, not automatic whale discovery |
| `WHALE_MIN_USD` | Large transfer threshold | Defaults to 10,000 USD estimated gross SOL transfer value |
| `JUPITER_API_KEY` | Swap execution | Required for the V2 execute endpoint; quote-only requests may work at keyless rate limits |
| `SUPABASE_URL` | Shared community chat | Supabase project URL |
| `SUPABASE_ANON_KEY` | Shared community chat | Supabase anon/public key |

For shared chat, run `supabase-chat.sql` in the Supabase SQL editor. The news bot combines CoinGecko trending data and RSS feeds and posts a briefing every 30 minutes. X posting requires a separate X API integration and credentials.

Keep all real credentials in `.env.local` or your deployment provider's secret manager. Never commit secrets or expose API keys in client-side code.

## Features and current behavior

### Market overview
- SOL/USD is requested from CoinGecko.
- The browser refreshes the reference price every 15 seconds.

### DEX comparison and spread scanner
- `GET /api/markets?mint=...` uses DexScreener's Solana pair index.
- It selects the highest-liquidity pool per DEX and shows price, liquidity and 24-hour volume.
- A spread is shown only when at least two distinct DEX venues pass the liquidity and volume filters.
- **Important:** this is an indicative indexed spot-price spread, not an executable arbitrage quote or guaranteed net profit. It does not deduct pool fees, price impact, slippage, priority fees, transaction costs or transfer/withdrawal restrictions. Always re-quote the exact size on both venues before trading.
- Jupiter is an aggregator, not a standalone pool venue, so its best route appears in the swap module rather than being mislabeled as a DEX.

### Whale alerts
- `GET /api/whales` reads recent Helius Enhanced Transactions for the addresses in `HELIUS_WHALE_WALLETS`.
- Large SOL transfers are valued using the CoinGecko SOL/USD reference price.
- Helius swap classifications may be labelled as possible token buys or sells when parsed transfer directions support that inference. It is not proof of trade motive; transfers can also be wallet movements, liquidity actions or exchange deposits.

### RugCheck
- `GET /api/rugcheck?mint=...` validates a Solana public key and retrieves the token report.
- The dashboard shows report score, available liquidity fields, authority flags and risk indicators where supplied by RugCheck.
- Risk checks are signals, not proof of safety. Always inspect the complete report and on-chain token state.

### Jupiter swaps
- `GET /api/jupiter?inputMint=...&outputMint=...&amount=...` requests a quote from Jupiter Swap API V2.
- After connecting an injected Solana wallet, the user can request a fresh order, review it, and explicitly approve the transaction in the wallet.
- `POST /api/jupiter/execute` forwards the signed transaction and order request ID to Jupiter's managed execution endpoint.
- The server never holds a wallet private key. Transactions are only signed by the user's wallet after a deliberate action.
- Execution requires `JUPITER_API_KEY`. Test with small amounts first; wallet approval does not guarantee a transaction will land.

### Trending assets
- `GET /api/trending` provides CoinGecko trending search results. Trending status is not a trading signal.

## API routes
- `GET /api/price`
- `GET /api/chart?mint=...`
- `GET /api/health`
- `GET /api/markets?mint=...`
- `GET /api/jupiter?inputMint=...&outputMint=...&amount=...[&taker=...]`
- `POST /api/jupiter/execute`
- `GET /api/rugcheck?mint=...`
- `GET /api/whales`
- `GET /api/trending`

## Production checklist
- Add API keys to the deployment environment (not Git).
- Configure the Helius wallet watchlist and minimum transfer threshold.
- Run `npm run typecheck` and `npm run build`.
- Test the APIs against real credentials and provider quotas.
- Connect a wallet and test a small Jupiter swap on mainnet only after reviewing the quote, token pair and transaction.
- Add rate limiting and request authentication to public endpoints before opening the app to unrestricted traffic.
- Configure monitoring, error reporting and provider usage alerts.

SolChrome is experimental market software, not financial advice and not a promise of trading profits.

# SolChrome

**Find Arbitrage. Follow Whales. Trade Smarter.**

SolChrome is a Solana market-intelligence dashboard for comparing DEX pool prices, identifying indicative cross-venue spreads, monitoring configured wallets, inspecting token risk, requesting Jupiter swap orders and discussing market activity in a shared community chat.

## Stack
- Next.js App Router, React 19 and TypeScript
- Tailwind CSS and custom responsive dashboard UI
- **CoinGecko API as the primary market-data provider** for SOL price, chart history, trending search and market briefing context
- DexScreener Solana pair index for cross-DEX pool comparisons
- Helius Enhanced Transactions for configured wallet activity
- Jupiter Swap API V2 for quote/order and managed execution
- RugCheck token reports
- RSS market headlines and Supabase shared community chat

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
| `COINGECKO_PRO_API_KEY` | CoinGecko Pro | Preferred when using a paid Pro plan; takes precedence over Demo |
| `COINGECKO_DEMO_API_KEY` | CoinGecko Demo | Use this for the free Demo plan; the app sends the Demo-specific authentication header |
| `BINANCE_API_KEY` / `BINANCE_API_SECRET` | Binance network checks only | Optional, server-only read access for checking asset deposit/withdrawal networks; do not enable trading or withdrawal permissions. Public order books do not need keys |
| `SOLCHROME_CEX_TAKER_FEE_BPS` | Cross-exchange estimate | Optional assumed taker fee in basis points per side (e.g. `10` = 0.10%). Set it to your actual fee tier; blank means gross estimates only |
| `HELIUS_API_KEY` | Wallet activity | Server-side only |
| `HELIUS_WHALE_WALLETS` | Wallet activity | Comma-separated addresses to monitor; this is a configured watchlist, not automatic whale discovery |
| `WHALE_MIN_USD` | Large transfer threshold | Defaults to 10,000 USD estimated gross SOL transfer value |
| `JUPITER_API_KEY` | Swap execution | Required for the V2 execute endpoint |
| `SUPABASE_URL` | Shared community chat | Supabase project URL |
| `SUPABASE_ANON_KEY` | Shared community chat and reactions | Public/anon key, subject to the included row-level security policies |
| `SUPABASE_SERVICE_ROLE_KEY` | News bot publishing | Server-only; never use a `NEXT_PUBLIC_` prefix or expose it to the browser |

For shared chat, run `supabase-chat.sql` in the Supabase SQL editor. The browser attempts to publish a CoinGecko/RSS briefing on page load and then every 30 minutes while the dashboard is open. Publishing requires the server-only Supabase service-role key. X posting requires a separate X API integration and credentials.

Keep all real credentials in `.env.local` or your deployment provider's secret manager. Never commit secrets or expose API keys in client-side code.

## Features and current behavior

### CoinGecko market overview
- SOL/USD is requested from CoinGecko.
- Pro credentials use `https://pro-api.coingecko.com/api/v3` and the `x-cg-pro-api-key` header.
- Demo credentials use `https://api.coingecko.com/api/v3` and the `x-cg-demo-api-key` header.
- If both keys are configured, Pro takes precedence. If neither is configured, the public CoinGecko endpoint is attempted, but this is not the recommended deployment configuration.
- The browser refreshes the reference price every 60 seconds; the chart and trending endpoints use server-side caching where appropriate.

### DEX comparison and spread scanner
- `GET /api/markets?mint=...` uses DexScreener's Solana pair index.
- It selects the highest-liquidity pool per DEX and shows price, liquidity and 24-hour volume.
- A spread is shown only when at least two distinct DEX venues pass the liquidity and volume filters.
- **Important:** this is an indicative indexed spot-price spread, not an executable arbitrage quote or guaranteed net profit. It does not deduct pool fees, price impact, slippage, priority fees, transaction costs or transfer/withdrawal restrictions. Always re-quote the exact size on both venues before trading.
- Jupiter is an aggregator, not a standalone pool venue, so its best route appears in the swap module rather than being mislabeled as a DEX.

### Multi-asset discovery and exchange tickers
- `GET /api/assets` combines CoinGecko's Solana ecosystem market category with `/coins/list?include_platform=true` to discover market-tracked Solana-native tokens that have an explicit Solana contract address, then adds issuer-specific tokenized stocks, ETFs and commodities from CoinGecko's RWA catalogue. This broadens the list beyond RWAs and can include assets such as JUP, MET and RAY when they are indexed in CoinGecko's Solana category. It is not a complete registry of every Solana mint or every exchange listing; exchange ticker availability is checked separately.
- The Solana-native token catalogue uses the top 250 assets returned by CoinGecko's Solana ecosystem category on each one-hour cache refresh and requires an explicit Solana platform mapping. The RWA catalogue separately checks a bounded list of the highest-market-cap RWAs. Each issuer's token is kept separate because different issuers can have different Solana mints for the same underlying asset.
- `GET /api/opportunity-discovery[?minLiquidityUsd=25000&minVolume24hUsd=10000]`\n- `GET /api/token-search?q=...` searches CoinGecko Onchain/GeckoTerminal pools on Solana by token name, symbol or mint address, and searches CoinGecko's RWA index by the underlying company or asset name. RWA results resolve each issuer token's Solana platform address, so a company search can return several distinct issuer mints. Search results are indexed pools/RWAs, not every token mint on the chain.
- `GET /api/asset-markets?coinId=...&mint=...` retrieves CoinGecko tickers for Binance, OKX, Bybit, Coinbase (GDAX), Gate.io and KuCoin where those venues are indexed for the exact CoinGecko token ID, then fetches a public order-book snapshot from each supported venue for one top-volume USD/stablecoin pair when available. These book endpoints are public and do not require exchange API keys. The UI shows best bid/ask, spread and top-level quote-currency depth; it is a snapshot, not a locked execution price.
- The same endpoint compares qualifying Solana DEX pools with CEX tickers that have CoinGecko's green trust score, then returns an indicative gross last-trade spread when liquidity/volume filters pass. Separately, it fetches public order books for the selected token's exact base-symbol USD/stablecoin pairs and simulates buying a user-selected notional (default `$1,000`, configurable from `$10` to `$100,000` in the RWA and token-search panels) across visible asks on one exchange, then selling the acquired quantity across visible bids on another exchange. Recalculating the selected size refreshes the order-book and Jupiter DEX↔CEX estimates using the same notional. It compares the six supported venues and reports the best depth-based gross estimate. If `SOLCHROME_CEX_TAKER_FEE_BPS` is configured, it also subtracts the assumed fee on both sides; otherwise it deliberately reports gross-before-fees only.
- For tokens with CoinGecko Onchain token metadata and a usable Jupiter route, the same endpoint also compares both directions of DEX-to-CEX arbitrage: spend USDC through a Jupiter route and simulate selling the received token into CEX bids, or buy from CEX asks and request a Jupiter route back to USDC. Token decimals come from CoinGecko Onchain metadata rather than a guessed default. Jupiter's quoted output amount incorporates the route's quoted swap fees and price impact; the estimate additionally subtracts the configured CEX taker fee for the CEX leg when available. This is a quote-plus-order-book snapshot, not a guaranteed fill, and it excludes wallet/priority fees, transfer costs, latency, taxes and deposit/withdrawal restrictions. A missing token-decimals response, route or sufficient CEX depth skips the estimate rather than fabricating a result.
- The Markets panel uses a fixed-height, independently scrollable asset list so a large catalogue does not expand the whole page. Users can filter Solana tokens separately from stocks, ETFs, commodities and other RWAs, pass a selected Solana mint into the DEX market scanner and inspect available centralized-exchange tickers.
- RWA discovery and market data are cached; on-chain search uses a shorter cache. API failures and plan/rate-limit restrictions are surfaced without blocking the rest of the dashboard.
- The order-book calculation is a snapshot simulation, not a guaranteed fill or complete net-arbitrage engine. It excludes transfer costs, deposit/withdrawal availability, network delays, taxes, exchange-specific fee differences unless the configured fee assumption reflects them, latency and changing depth. Stablecoin quote assets are treated as USD-equivalent. A CEX ticker does not prove that an exchange supports deposits or withdrawals over Solana. A tokenized stock is not necessarily direct ownership of the underlying security.

### Automatic arbitrage opportunity monitor
- When a token's CEX market panel is open, the dashboard runs a periodic snapshot monitor for that selected asset and trade size. It refreshes the existing /api/asset-markets analysis at a user-selected interval (30 seconds, 60 seconds, 2 minutes or 5 minutes) and evaluates the best CEX-to-CEX and Jupiter DEX-to-CEX estimates.
- Users can set a minimum estimated net-profit threshold in USD. The monitor labels a snapshot above threshold only when a net estimate is available; when the CEX fee assumption is not configured, it explicitly marks profitability as unverified rather than promoting a gross spread as a net opportunity.
- It shows the last checked time, refresh state, recent checks and when a previously above-threshold opportunity is no longer above the threshold. Monitoring is limited to the currently selected asset while its market panel is mounted; it is not a chain-wide scanner or a websocket feed. Users can optionally enable browser notifications for newly detected above-threshold net opportunities.
- This is near-live polling of independent provider snapshots, not atomic cross-exchange execution. API/provider caching, network latency, transfer and withdrawal restrictions, wallet/priority fees, changing liquidity and actual exchange fee tiers can invalidate a displayed estimate. It does not place or execute orders.


### Market-wide opportunity radar
- `GET /api/opportunity-discovery` uses CoinGecko as the primary discovery layer. It combines CoinGecko Search/Trending coin IDs, CoinGecko Onchain trending Solana pools, per-token indexed Solana pools for a bounded set of trending assets, and the CoinGecko RWA catalogue with issuer-specific Solana platform mappings. It filters pool candidates by configurable minimum DEX liquidity and 24-hour pool volume, removes stablecoin base/quote assets, deduplicates by exact mint and ranks candidates using a liquidity/volume-weighted discovery score. The wider trending and RWA indexes seed additional CoinGecko pool lookups; they do not replace CoinGecko or introduce another market-data provider.
- The dashboard exposes minimum liquidity, minimum 24-hour volume, trade-size and estimated net-profit thresholds. It checks up to eight newly discovered assets per cycle plus recently qualifying assets carried forward for disappearance detection (maximum twelve), with two concurrent market-analysis requests, using the existing CEX order-book and Jupiter DEX↔CEX estimator.
- Results are ranked by estimated net profit when the fee assumption is configured; otherwise gross estimates are shown as unverified. The radar tracks new qualifying opportunities and opportunities that no longer meet the threshold, and supports optional browser notifications.
- Discovery refreshes every 5, 10 or 15 minutes. CoinGecko remains the primary asset-discovery and market-intelligence provider; Jupiter is used only for Solana swap-route quotes, while direct exchange APIs supply order-book snapshots for depth verification. The radar checks a bounded set of CoinGecko trending assets and RWA-derived Solana mints, and requires an indexed Solana pool with a CoinGecko ID to pass liquidity/volume filters. It is not a full Solana mint crawler. Tokens without supported CEX order books may not produce estimates. The market-wide scanner does not execute trades.

### Multi-asset opportunity watchlist
- The Solana token search results include a Monitor action for assets with a CoinGecko ID. Users can add up to five assets to a watchlist and remove them individually.
- The watchlist polls the existing asset-market analysis for each selected mint at 60-second, 2-minute or 5-minute intervals. Requests are bounded to two assets at a time to reduce provider bursts; each token is evaluated using the CEX-to-CEX order-book estimate and Jupiter DEX-to-CEX quote estimate returned by the existing API. The simulated notional is adjustable from $10 to $100,000 (default $1,000), and users can optionally enable browser notifications for newly detected above-threshold net opportunities.
- A minimum net-profit threshold is configurable. Only estimates with a configured CEX taker-fee assumption can be marked above the net threshold; gross-only results are explicitly marked unverified. Each asset displays its latest check time, best estimate and snapshot status.
- This is a user-curated watchlist, not an automatic chain-wide token discovery crawler. It is periodic polling of independent provider snapshots, not a WebSocket feed or synchronized executable order books. Provider quotas, cached data, network latency, transfer eligibility, wallet/priority fees, taxes and exchange-specific fees can materially change outcomes. No trades are executed.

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

### Trending assets and market chat
- `GET /api/trending` provides CoinGecko trending search results. Trending status is not a trading signal.
- `GET /api/news` returns CoinGecko trending context and RSS headlines.
- `/api/chat` reads and posts shared community messages through Supabase.
- `/api/chat/reaction` records guest likes and dislikes.
- `/api/chat/news` publishes a rate-limited news-bot briefing while the dashboard is open. News-bot writes use the server-only service-role key.

## API routes
- `GET /api/assets`
- `GET /api/token-search?q=...`
- `GET /api/binance-network?coin=...&mint=...`
- `GET /api/asset-markets?coinId=...`
- `GET /api/price`
- `GET /api/chart?mint=...`
- `GET /api/health`
- `GET /api/markets?mint=...`
- `GET /api/jupiter?inputMint=...&outputMint=...&amount=...[&taker=...]`
- `POST /api/jupiter/execute`
- `GET /api/rugcheck?mint=...`
- `GET /api/whales`
- `GET /api/trending`
- `GET /api/news`
- `GET|POST /api/chat`
- `POST /api/chat/reaction`
- `POST /api/chat/news`

## Production checklist
- Add API keys to the deployment environment (not Git); configure one CoinGecko key (Pro or Demo). Add optional Binance read-only credentials for network checks. Set `SOLCHROME_CEX_TAKER_FEE_BPS` only if you know your actual taker fee; otherwise the depth model remains gross-before-fees.
- Configure the Helius wallet watchlist and minimum transfer threshold.
- Configure Supabase and run `supabase-chat.sql`; keep the service-role key server-side only.
- Run `npm run typecheck` and `npm run build`.
- Test the APIs against real credentials and provider quotas.
- Connect a wallet and test a small Jupiter swap on mainnet only after reviewing the quote, token pair and transaction.
- Add rate limiting and request authentication to public endpoints before opening the app to unrestricted traffic.
- Configure monitoring, error reporting and provider usage alerts.

SolChrome is experimental market software, not financial advice and not a promise of trading profits.

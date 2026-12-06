# SolChrome

**Find Arbitrage. Follow Whales. Trade Smarter.**

SolChrome is a Solana market-intelligence workspace for traders. The product is designed around three connected modules: exchange comparison (G), arbitrage research (M), and large-wallet monitoring (J), with token-risk lookup and swap routing alongside them.

## Stack
- Next.js App Router, React and TypeScript
- Tailwind CSS
- Birdeye SOL pricing with CoinGecko Pro fallback
- Helius Enhanced Transactions for configured wallet history
- Jupiter Swap API V2 for quote-only routing
- RugCheck token risk reports

## Run locally
From the repository root:

```bash
cd solchrome
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Environment variables
- `BIRDEYE_API_KEY`: Birdeye SOL price data.
- `COINGECKO_PRO_API_KEY`: CoinGecko Pro fallback and trending markets.
- `HELIUS_API_KEY`: Helius wallet transaction history.
- `HELIUS_WHALE_WALLETS`: up to 10 comma-separated wallet addresses to monitor.
- `WHALE_MIN_USD`: minimum estimated gross SOL transfer value for an alert (default 10,000 USD).
- `JUPITER_API_KEY`: optional Jupiter Swap API V2 key for higher production rate limits; quote-only access is available without a key but is rate-limited.

Keep secrets in `.env.local`. Never commit real API keys.

## API routes
- `GET /api/price`: SOL/USD with Birdeye and CoinGecko fallback.
- `GET /api/jupiter?inputMint=...&outputMint=...&amount=...`: Jupiter Swap V2 quote. Amount is in the input token's smallest units. No wallet/taker is passed, so no transaction is built or sent.
- `GET /api/rugcheck?mint=...`: RugCheck token report.
- `GET /api/whales`: large SOL transfers from explicitly configured wallets.
- `GET /api/trending`: CoinGecko trending results.

## Product status and accuracy
- The SOL card is an aggregated market reference price. It is **not** a Raydium, Orca or Jupiter venue quote.
- The arbitrage scanner is not yet enabled. A defensible opportunity requires comparable buy and sell quotes for the same token size, route fees, slippage, liquidity, priority fees and transaction costs. The UI intentionally does not fabricate spreads.
- Jupiter is currently quote-preview only. Wallet connection, signing and transaction execution are not enabled.
- Helius alerts are based on gross SOL transfer value for configured wallets. They do not label a transfer as a buy or sell; a transfer alone does not establish trading intent.
- RugCheck reports risk indicators, not a guarantee of safety.
- Birdeye and CoinGecko values are provider-reported market data and can differ from executable pool prices.

## Security
- API keys are read only on the server.
- User-supplied mint addresses are validated as Solana public keys before proxying.
- External requests use bounded timeouts.
- `.env.local` is ignored by Git.

SolChrome is experimental software, not financial advice and not a promise of trading profits.

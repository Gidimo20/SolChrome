# SolChrome

**Find Arbitrage. Follow Whales. Trade Smarter.**

SolChrome is an early-stage Solana market-intelligence dashboard for comparing market data, reviewing potential spreads, monitoring configured wallets, checking token risk and previewing Jupiter swap quotes.

## Stack
- Next.js App Router, React, TypeScript
- Tailwind CSS
- Birdeye price API with CoinGecko fallback
- Helius wallet transaction history
- Jupiter quote API
- RugCheck token report API

## Local setup
1. Enter the app directory: `cd solchrome`
2. Install dependencies: `npm install`
3. Copy `.env.example` to `.env.local` and add your API keys.
4. Start the development server: `npm run dev`

## Environment
- `BIRDEYE_API_KEY`: Birdeye price endpoint
- `COINGECKO_PRO_API_KEY`: CoinGecko Pro backup and trending feed
- `HELIUS_API_KEY`: Helius wallet transaction history
- `HELIUS_WHALE_WALLETS`: comma-separated wallet addresses to monitor

Keep real keys in `.env.local`. Never commit that file.

## Current MVP scope
- SOL/USD price polling with provider fallback
- RugCheck token report lookup
- Jupiter quote preview for SOL to USDC
- Helius transaction history for explicitly configured wallets
- Dashboard layout with modules for DEX comparison and arbitrage

## Important limitations
- The DEX table currently displays a market reference price, not independent executable quotes from Raydium, Orca and Jupiter.
- The arbitrage scanner is intentionally marked as pending. A reliable spread calculation needs fresh venue-specific buy and sell quotes, pool fees, slippage, transaction costs and liquidity checks. A price difference alone is not guaranteed profit.
- Whale monitoring currently reports transactions from configured wallets. It does not infer a buy/sell direction or USD whale size from every transaction.
- Jupiter integration currently requests a quote only. Wallet connection, transaction signing and submission are not enabled.
- RugCheck results are risk signals, not a guarantee of safety.
- The UI's wallet button is a placeholder until wallet-adapter integration is added.

## API routes
- `GET /api/price`
- `GET /api/jupiter?inputMint=...&outputMint=...&amount=...` (raw token units)
- `GET /api/rugcheck?mint=...`
- `GET /api/whales`
- `GET /api/trending`

This is an experimental software project, not financial advice or a promise of trading profits.

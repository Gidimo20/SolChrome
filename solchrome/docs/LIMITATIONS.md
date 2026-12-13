# Limitations

- Net profit covers exchange trading fees only. Transfer, withdrawal and network fees, deposit availability, delay and tax are not included.
- Estimates are snapshots and not atomic. USD, USDT and USDC are treated as one dollar.
- Coverage depends on what CoinGecko indexes. Whale activity covers up to 12 busy pools, not the chain.
- The on-chain scanner fallback has no liquidity check or risk score.
- Until `supabase-rate-limits.sql` is run, rate limits are counted per server instance, not globally. Ordinary reads are always counted that way.
- The watchlist and browser alerts work only while the site is open. Telegram alerts run without it.
- Unless `CHAT_REQUIRE_SIGN_IN` is on, names can be impersonated and votes stuffed with made-up keys. Reports are counted once per connection, so people sharing one count as one.
- Until `supabase-chat-moderation.sql` is run, reporting does not work, reaction keys stay readable and counts are capped.
- Legal pages are drafts that need professional review.
- Browser tests use mocked API responses, so they do not exercise the server routes or providers.
- Telegram alerts are checked about every 10 minutes (GitHub may delay runs), at most 30 token scans per run.
- An alert whose delivery times out is not retried, to avoid duplicates.
- Live prices come from Binance in USDT, only for tokens listed there.
- Wallet history needs a Helius key and shows 25 transactions at a time.
- Holdings leave out NFTs, staked SOL and funds inside other apps. A token with no price, a pool under $10,000, or a holding worth more than half its pools is listed but not counted in the total. Only the first 300 tokens are priced.
- Wallet connection supports the Phantom, Solflare and Backpack browser extensions. Most phone browsers have no extension, so paste an address there or open the site inside the wallet's own browser. It has been tested with a simulated wallet, not a real extension.
- Top tokens and the heatmap cover tokens whose home chain CoinGecko lists as Solana. Their volume covers every venue, not only Solana.

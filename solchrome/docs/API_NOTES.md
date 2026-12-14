# API notes

Observed during development (December 2026).

| Service | Behaviour seen |
|---|---|
| CoinGecko tickers | `trust_score` is `null`; `is_stale`, `is_anomaly` and `coin_id` are present. |
| CoinGecko onchain | Returns 401 without a key. Keyless requests are rate limited quickly. |
| CoinGecko coin list | Of 33 tokens checked, those native to Solana list `solana` first in `platforms`, and those bridged from other chains do not. Wrapped copies made on Solana also list it first. |
| Jupiter `swap/v2/build` | `dexes` limits routing to the named pool programs; `swap/v2/order` ignored it. Needs a `taker`, and accepts the all-zero address. No route returns HTTP 400. Works without a key at 30 requests a minute; `priceImpactPct` is a fraction. |
| RugCheck report | Often slow (over 10s) or HTTP 400 "unable to generate report", including for large tokens. |
| Helius | A rejected key returns HTTP 401 with a plain-text body. Wallet labels return 403 on plans without them. |
| GeckoTerminal trades | `kind` is relative to the pool's base token, so a token sold for SOL is a `sell` with SOL as the quote. |

Provider calls are reads, except Telegram messages. Writes go to Supabase (chat, reactions, reports, alert subscriptions). Messages carry a client-generated ID, so a retry does not duplicate them.

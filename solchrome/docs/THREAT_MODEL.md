# Threat model

## Secrets and what a leak allows
| Secret | If leaked |
|---|---|
| CoinGecko, Jupiter, Helius keys | Someone else uses the quota or bill. Rotate the key. |
| Binance key | Read access to account data. It must never have trading or withdrawal rights. |
| Supabase service role key | Full database access. Server only, needed for alerts. |
| Telegram bot token | Messages can be sent as the bot. Revoke it in BotFather. |
| Cron and webhook secrets | Fake alert runs or bot updates. Change them. |
| Supabase anon key | Same access as any visitor, limited by row-level security. |

No key can move funds, and the app holds no user funds. Wallet connection is view only: the code has no call that requests a signature. Anyone who can deploy could add one, so hosting access is the thing to protect.

## Not defended
- Distributed traffic that stays under per-visitor limits and drains provider quota.
- Impersonation and vote stuffing with made-up keys in chat. Someone with three network addresses can hide any message while sign-in is off.
- False or manipulated data from providers, beyond the staleness, price-distance and spread filters.
- Anyone with the anon key can write to chat tables directly, bypassing the server checks. Row-level security is the only limit there.

## Most worth attacking first
1. Chat abuse while `CHAT_REQUIRE_SIGN_IN` is off.
2. Provider quota exhaustion. Estimates are never cached, so each one makes fresh exchange and Jupiter calls. The landing page runs one for every visitor.
3. Fake pools with inflated liquidity that appear in discovery, trending and wallet values. Search puts CoinGecko-listed tokens above unlisted copies.

# Threat model

## Secrets and what a leak allows
| Secret | If leaked |
|---|---|
| CoinGecko, Jupiter, Helius keys | Someone else uses the quota or bill. Rotate the key. |
| Supabase service role key | Full database access. Server only, needed for alerts and the Reality check scoreboard. Only results the server quoted itself are written to the scoreboard. |
| Telegram bot token | Messages can be sent as the bot. Revoke it in BotFather. |
| Cron and webhook secrets | Fake alert runs or bot updates. Change them. |
| Supabase anon key | Same access as any visitor, limited by row-level security. |

No server key can move funds, and the app holds no user funds. “Make this trade” does ask the visitor’s wallet to sign a transaction built by this server from Jupiter’s instructions. The browser checks only that the visitor is the one signer and fee payer; it does not decode the swaps. So a compromised deployment, dependency or Jupiter response could offer a transaction that takes funds, and the wallet’s own preview is the last defence. Protect hosting access and dependency updates above everything else.

## Not defended
- Distributed traffic that stays under per-visitor limits and drains provider quota.
- Impersonation and vote stuffing with made-up keys in chat. Someone with three network addresses can hide any message while sign-in is off.
- False or manipulated data from providers, beyond the liquidity, volume and spread filters.
- Anyone with the anon key can write to chat tables directly, bypassing the server checks. Row-level security is the only limit there.

## Most worth attacking first
1. Chat abuse while `CHAT_REQUIRE_SIGN_IN` is off.
2. Provider quota exhaustion. Estimates are never cached, so each one makes up to nine fresh Jupiter calls against a shared limit. The landing page runs one for every visitor.
3. Fake pools with inflated liquidity that appear in discovery, trending and wallet values. Search puts CoinGecko-listed tokens above unlisted copies.

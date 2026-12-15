<div align="center">

<img src="solchrome/app/icon.svg" alt="SolChrome logo" width="72" />

# SolChrome

**Solana market intelligence that shows you the market, and what acting on it would really cost.**

Prices, markets, token safety, whales, wallets, alerts and chat, powered by the CoinGecko API. Decentralized exchanges only. Missing data never shown as good news.

[![CI](https://github.com/Gidimo20/SolChrome/actions/workflows/solchrome-ci.yml/badge.svg?branch=main)](https://github.com/Gidimo20/SolChrome/actions/workflows/solchrome-ci.yml)
[![Tests](https://img.shields.io/badge/tests-124%20passing-22C55E?style=flat)](#tested-not-claimed)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Live](https://img.shields.io/badge/live-solchrome.vercel.app-000000?style=flat)](https://solchrome.vercel.app)
[![Non-custodial](https://img.shields.io/badge/wallet-you%20approve%20every%20trade-2F6D16?style=flat)](#trust-model)

**[Demo video](https://x.com/FatherDg/status/2132898863052640400)** · **[Live app](https://solchrome.vercel.app/app)** · **[Docs](https://solchrome.vercel.app/docs)** · **[Try it in 90 seconds](#try-it-in-90-seconds)** · **[How an estimate works](#how-an-estimate-works)** · **[Limitations](solchrome/docs/LIMITATIONS.md)**

</div>

![SolChrome showing a Solana token with its price chart, DEX pools and the estimated result after fees](solchrome/public/screenshot-dark.png)

<details>
<summary><b>More screenshots</b></summary>

| Light theme | Phone, dark | Phone, light |
| --- | --- | --- |
| <img src="solchrome/public/screenshot-light.png" alt="SolChrome in the light theme" width="360" /> | <img src="solchrome/public/screenshot-dark-phone.png" alt="SolChrome on a phone, dark theme" width="180" /> | <img src="solchrome/public/screenshot-light-phone.png" alt="SolChrome on a phone, light theme" width="180" /> |

</details>

---

## The idea

A number on a screen is rarely the number you keep. A token can show a different price on every
Solana DEX and the gap looks like free money, but price impact, fees and a stale or fake pool
usually take it. Most dashboards show the number and stop there.

**SolChrome shows the number, then what could be wrong with it.** That one idea runs through
every page of the app, and missing data is never shown as good news:

| Page | The number | What could be wrong, and what SolChrome shows |
| --- | --- | --- |
| **Overview and Markets** | SOL chart, heatmap, top and trending tokens, search across tokens and tokenized stocks, ETFs and commodities | Coverage is limited to what CoinGecko indexes, and the page says so |
| **Token page** | Price, volume, liquidity, DEX pools | A pool price says nothing about how much you can trade, so pools with little liquidity or volume are filtered out |
| **Arbitrage** | A price gap between two DEXs | Fees and price impact at your trade size, shown as a net result even when it is a loss |
| **Reality check** | How many gaps exist | How many a real route could still profit from after costs |
| **Token safety and Scanner** | Mint and freeze authority, top holders | When RugCheck can't answer, only on-chain facts are shown, with a note on what wasn't checked |
| **Whales** | Large trades, grouped by wallet | Wallets trading both ways are marked and hidden by default, and a quiet feed says so |
| **Wallets** | What a wallet holds and its value | Tokens whose pools could not absorb the holding are left out of the value |
| **Watchlist and alerts** | A threshold you set | One alert per crossing, so it doesn't nag |
| **Community** | A public market chat | Names are not verified unless sign-in is on |

## The cost estimate

The cost estimate is the sharpest example of the idea. For the trade size you choose, it gets a real quote to buy on one Solana DEX and another to
sell on a different one, subtracts network fees and shows what is left, even when the answer is a loss:

```text
compared:     Solana spot DEXs, quoted one at a time through Jupiter
included:     pool fees and price impact at your trade size
subtracted:   network fees for both swaps, at your own figure
left out:     price moves between the swaps, failed transactions, MEV, rent, tax (always stated)
```

- **Your size, not the last price.** A $10,000 trade is quoted at that size, so thin pools show up as a worse result.
- **The same token on every side.** Quotes and pools are matched by mint address, never by ticker.
- **Never an old estimate.** Quotes and results are not cached, and a result that can't be refreshed is removed.
- **Large trades, read correctly.** A token sold for SOL is a sale, and wallets trading both ways are marked and hidden by default.
- **Token safety that admits gaps.** If RugCheck can't answer, you see only on-chain facts and a note on what wasn't checked.
- **Trade without leaving.** Both swaps go in one transaction that cancels itself if it would not pay.
- **A scoreboard for the gap.** The Reality check counts how many gaps in CoinGecko’s pool prices a real route could still profit from.
- **Alerts that don't nag.** One alert when a token crosses your threshold, and another only after it has dropped back.

**Connecting a wallet is optional. SolChrome never holds funds or trades on its own: a trade happens only when you press “Make this trade” and approve it in your wallet.**

---

## Try it in 90 seconds

**Live: [solchrome.vercel.app](https://solchrome.vercel.app)**. No account or wallet needed.

1. Look around the **[overview](https://solchrome.vercel.app/app)**, then open **[Markets](https://solchrome.vercel.app/markets)** and search for a token, such as `JUP`.
2. On its page, read **DEX arbitrage estimate**: where to buy, where to sell, and the net result on $1,000.
3. Change the trade size to `50000` and press **Recalculate** to see price impact eat into the result.
4. Scroll to **Token safety** for mint and freeze authority and how much the largest accounts hold.
5. Press **Watch**, then open **[Arbitrage](https://solchrome.vercel.app/arbitrage)** to set a threshold and turn on alerts.
6. Open **[Whales](https://solchrome.vercel.app/whales)** and click a wallet to see what it holds, and what it recently gained and lost.

|        |                                                                 |
| ------ | --------------------------------------------------------------- |
| **124** | automated tests: 54 logic and route tests, 70 browser tests |
| **60+** | Solana DEXs supported, the most relevant 3 to 4 quoted per token |
| **5%** | widest pool gap shown; anything wider is treated as bad data    |
| **0**  | funds or keys held, and trades made without your approval       |

Or check the live system from a terminal:

```bash
curl -s "https://solchrome.vercel.app/api/asset-markets?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&tradeSizeUsd=1000" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(r.estimate,r.venuesQuoted,r.warnings)})'
```

---

## Contents

- [The idea](#the-idea)
- [The cost estimate](#the-cost-estimate)
- [Seen on live data](#seen-on-live-data)
- [How the CoinGecko API is used](#how-the-coingecko-api-is-used)
- [How Solana is used](#how-solana-is-used)
- [Built from 1 December onwards](#built-from-1-december-onwards)
- [Data sources in use](#data-sources-in-use)
- [How an estimate works](#how-an-estimate-works)
- [Architecture](#architecture)
- [The lines that hold the line](#the-lines-that-hold-the-line)
- [Tested, not claimed](#tested-not-claimed)
- [Engineering decisions](#engineering-decisions)
- [What works today, what needs setup](#what-works-today-what-needs-setup)
- [Trust model](#trust-model)
- [Live product surface](#live-product-surface)
- [Tech stack](#tech-stack)
- [Project layout](#project-layout)
- [Run it locally](#run-it-locally)
- [What's next](#whats-next)
- [How it was built](#how-it-was-built)

---

## Seen on live data

The cost estimate on four well-known tokens. Measured on 2026-12-14 against live Jupiter quotes. Net results after $0.05 of network fees:

| Token | Best result on $1,000 | Best result on $50,000 |
| --- | --- | --- |
| **SOL** | **−$0.80** · Raydium → Orca | **−$177.49** · Orca → Raydium |
| **JUP** | **−$3.70** · Meteora → Orca | **−$2,148.09** · Meteora → Orca |
| **WIF** | **−$15.59** · Raydium → Orca | **−$45,194.09** · Raydium → Meteora |
| **BONK** | **−$7.28** · Meteora → Orca | **−$9,464.19** · Meteora → Orca |

None of them made money, and size made each one much worse, because a single DEX holds only
part of a token's liquidity. That is why SolChrome shows net results instead of gaps.

In a check on 2026-12-13, every large trade in the monitored pools came from two wallets buying and
selling the same tokens in nearly equal amounts. All were marked as two-way and hidden by default.

---

## How the CoinGecko API is used

CoinGecko is how SolChrome finds tokens, sees gaps and describes the market. Jupiter supplies the swap quotes that test those gaps.
The calls are in [`lib/coingecko.ts`](solchrome/lib/coingecko.ts) and run on the server, so the key never reaches the browser.
CoinGecko data is credited with "Powered by CoinGecko API" and "On-chain data provided by GeckoTerminal" under the data on each page.

| On screen | CoinGecko API endpoint |
| --- | --- |
| Reality check: the gap being tested | `/onchain/networks/solana/tokens/{mint}/pools` |
| DEX pools and pool gap on each estimate | `/onchain/networks/solana/tokens/{mint}/pools` |
| Market radar: which tokens to scan | `/search/trending`, `/onchain/networks/solana/trending_pools`, `/rwas/markets`, `/rwas/{id}`, `/coins/{id}` |
| Large trades | `/onchain/pools/megafilter`, `/onchain/networks/solana/pools/{pool}/trades` |
| Token page, wallet values | `/onchain/networks/solana/tokens/{mint}`, `/onchain/networks/solana/tokens/multi/{mints}` |
| Price charts, SOL price | `/coins/{id}/market_chart`, `/simple/price` |
| Markets, overview, search | `/coins/markets`, `/coins/list`, `/search`, `/onchain/search/pools`, `/rwas/*` |

---

## How Solana is used

- **Solana DEX data.** Pools, prices and trades for Solana tokens, always matched by mint address.
- **Real swap routes.** Jupiter quotes limited to one DEX at a time (Raydium, Orca, Meteora and others) test whether a gap can be traded at your size.
- **Trades from your wallet.** "Make this trade" builds both swaps as one Solana transaction. The chain cancels both unless the sale covers the purchase, network fees and your minimum profit. You approve it in your own wallet.
- **On-chain reads.** Solana RPC gives wallet balances and token facts: mint and freeze authority, and how much the largest accounts hold. Helius adds wallet history.
- **No custody.** The server holds no keys and sends nothing.

---

## Built from 1 December onwards

The repository history starts on 5 December 2026, so everything here was built in this window:

- A full Solana market app: overview, markets, token pages, scanner, whales, wallets, alerts and chat
- A Solana-only focus: DEX-to-DEX comparison, with centralized exchange feeds removed
- Quote-based arbitrage estimates that include fees and price impact at the visitor's trade size
- One-transaction trading from the wallet that cancels itself if it would not pay
- The **Reality check** scoreboard: how many gaps in CoinGecko's pool prices a real route could still profit from
- Large-trade feed that tells two-way wallets apart, a token safety scanner and view-only wallet pages
- Browser and Telegram alerts, community chat with email sign-in, and a status page
- 124 automated tests and CI

---

## Data sources in use

| Source | What SolChrome uses it for | Code |
| --- | --- | --- |
| **CoinGecko and GeckoTerminal** | Token identity, prices, charts, DEX pools, trades and search | [`lib/coingecko.ts`](solchrome/lib/coingecko.ts) |
| **Jupiter** | Swap quotes limited to one DEX at a time. Only the amounts are read; nothing is signed or sent | [`lib/arbitrage.ts`](solchrome/lib/arbitrage.ts) |
| **DexScreener** | Fallback for the DEX pools table when CoinGecko has none | [`api/markets`](solchrome/app/api/markets/route.ts) |
| **RugCheck and Solana RPC** | Risk flags, with plain on-chain facts when RugCheck can't answer | [`lib/scan.ts`](solchrome/lib/scan.ts) |
| **Solana RPC** | Wallet balances | [`lib/holdings.ts`](solchrome/lib/holdings.ts) |
| **Helius** | Wallet history, and wallet labels on plans that include them | [`lib/wallet.ts`](solchrome/lib/wallet.ts) |
| **Supabase, Telegram** | Chat, and alerts that work with the site closed | [`lib/alert-store.ts`](solchrome/lib/alert-store.ts) |

How each one really behaves, quirks included: [API notes](solchrome/docs/API_NOTES.md).

---

## How an estimate works

1. **Pick the DEXs.** Those in Jupiter’s best route for your size, then those with the deepest pools: three, or four with a Jupiter key.
2. **Quote the buy.** Ask Jupiter what your USDC buys on each, with routing limited to that DEX.
3. **Quote the sell.** Sell the tokens from the best buy on each of the other DEXs. Only the best buyer itself needs the second-best buy, so the whole comparison takes seven to nine quotes.
4. **Take off network fees.** $0.05 for both swaps unless you set your own.

```text
net = what the sale brings in − what the purchase cost − network fees
```

Pool fees and price impact are already inside the quotes. USDC counts as one dollar. The estimate quotes the two swaps separately. **Make this trade** puts them in one transaction, test-runs it and hands it to your wallet; the chain cancels both unless the sale covers the purchase, network fees and your minimum profit. A comparison cut short by Jupiter's rate limit is not shown at all.

---

## Architecture

```mermaid
flowchart LR
  V[Visitor's browser] -->|pages| N[Next.js on Vercel]
  N --> L{Rate limit}
  L --> R[API routes]
  R --> P[Pure logic in lib/]
  R --> M[CoinGecko · Jupiter · DexScreener]
  R --> S[RugCheck · Solana RPC · Helius]
  R --> D[(Supabase: chat and alerts)]
  G[GitHub Actions, every 10 minutes] -->|secret| R
  R --> T[Telegram]
```

API keys stay on the server. The sums live in [`solchrome/lib/`](solchrome/lib) with no network access, so they can be tested directly.

---

## The lines that hold the line

- **No stale estimates.** Results are sent with `no-store`, so neither the server, the CDN nor the browser keeps one.
- **No mixed-up tokens.** Quotes are asked for by mint address, whatever a token calls itself.
- **No silent gaps.** Missing figures show as "—" or "Not reported", never as zero or safe.
- **No duplicate alerts.** A crossing is recorded before the message is sent, so a crash can't send it twice.
- **No duplicate posts.** Each chat message carries its own ID, so a retry can't create a second copy.
- **No faked reports.** A guest's report counts once per connection, whatever the browser claims.
- **No public alert data.** The alerts table is closed to the public database key.

---

## Tested, not claimed

**124 automated tests**: 54 logic and route tests (`npm test`) and 70 browser tests
(`npm run test:e2e`, desktop and phone). CI runs them on every push, with lint, typecheck and the
production build. They need no keys, and the network is faked so results don't depend on providers being up.

| Proof | Test |
| --- | --- |
| An estimate is never stored by a cache | `an arbitrage estimate is never stored by a cache` ([`market-routes`](solchrome/lib/market-routes.test.ts)) |
| A result that can't be refreshed disappears | `an estimate is removed when it can no longer be refreshed` ([`e2e`](solchrome/e2e/app.spec.ts)) |
| A DEX is never compared with itself | `a DEX is never compared with itself` ([`arbitrage`](solchrome/lib/arbitrage.test.ts)) |
| A partial comparison is not shown | `a rate-limited quote gives no estimate rather than a partial one` |
| Selling a token for SOL is a sell | `a token swapped for SOL is a sell of the token, not a buy of SOL` ([`whales`](solchrome/lib/whales.test.ts)) |
| Telegram sends once per crossing, and `/stop` deletes | `Telegram alerts: subscribe, one alert per crossing, then /stop` ([`alerts-routes`](solchrome/lib/alerts-routes.test.ts)) |
| Alerts arrive on Android-style browsers | `an alert still arrives where only service workers may notify, as on Android` |
| Email sign-in works from code to sign-out | `email sign-in: send a code, verify it, post as that person, sign out` ([`chat-routes`](solchrome/lib/chat-routes.test.ts)) |
| One guest can't report twice | `a guest cannot report twice by inventing a new browser ID` |

---

## Engineering decisions

- **Decentralized only.** Every price and quote in an estimate comes from a Solana DEX.
- **Quotes over pool prices.** A pool price says nothing about how much you can trade there.
- **Show the loss.** Most estimates are slightly negative. Hiding that would make the tool useless.
- **Skip rather than guess.** No route on two DEXs, or a gap too big to be real, means no estimate, with the reason shown.
- **Fall back honestly.** The on-chain safety check is labelled as less complete than RugCheck's.
- **Server-side keys only.** The browser never sees a provider key or talks to the database directly.
- **Few dependencies.** Next.js and React are the only ones at runtime.

---

## What works today, what needs setup

| Feature | State |
| --- | --- |
| DEX estimates | Work without keys; a `JUPITER_API_KEY` doubles how many Jupiter allows |
| Prices, charts, search, pools, whales, wallet history | Works with a CoinGecko key, plus a Helius key for wallet history |
| Browser alerts | Work while the site is open |
| Chat | Posting and reactions work after `supabase-chat.sql`; reporting also needs `supabase-chat-moderation.sql` |
| Telegram alerts, chat sign-in | Built, and off until their settings are added |
| Reality check scoreboard | Off until `supabase-reality-check.sql` is run and `SUPABASE_SERVICE_ROLE_KEY` is set |
| Shared rate limits | Work after `supabase-rate-limits.sql`; until then each server counts separately |
| Wallet tags | Size and activity tags always work; wallet names need a Helius plan that includes them |
| Terms and privacy pages | Drafts that need professional review |

---

## Trust model

- **No key here can move funds.** The server holds no trading keys and sends nothing.
- **You sign, or nothing happens.** Connecting reads your public address. A signature is requested only for a trade you started. Read what your wallet shows: a tampered site could show something else.
- **Data providers can be wrong.** Filters catch implausible prices, not every bad one.
- **Estimates are snapshots.** Prices can move before you act.
- **Guest chat names aren't verified.** Turning on sign-in gives each name one owner.
- **Contributors and hosting are trusted.** Whoever can deploy can change what the site shows.

What each secret allows if leaked, and what isn't defended: [THREAT_MODEL.md](solchrome/docs/THREAT_MODEL.md). What isn't covered: [LIMITATIONS.md](solchrome/docs/LIMITATIONS.md).

---

## Live product surface

| Route | What it shows |
| --- | --- |
| [`/`](https://solchrome.vercel.app) | Landing page with a live estimate, prices and large trades |
| [`/app`](https://solchrome.vercel.app/app) | SOL chart, live feed, market heatmap, top tokens and trending pools |
| [`/arbitrage`](https://solchrome.vercel.app/arbitrage) | Your watchlist, alerts and a radar of busy tokens |
| [`/markets`](https://solchrome.vercel.app/markets) | Search across tokens and tokenized stocks, ETFs and commodities |
| `/token/:mint` | Chart, DEX estimate, DEX pools, safety and large trades |
| [`/whales`](https://solchrome.vercel.app/whales) | Trades of $100,000 or more, grouped by wallet |
| `/wallet/:address` | What a wallet holds, and what it recently gained and lost |
| [`/scanner`](https://solchrome.vercel.app/scanner) | Token safety check |
| [`/community`](https://solchrome.vercel.app/community) | Public chat |
| [`/docs`](https://solchrome.vercel.app/docs) · [`/status`](https://solchrome.vercel.app/status) | How it works, and what is up right now |

---

## Tech stack

- **App:** Next.js 15 · React 19 · TypeScript · Tailwind CSS
- **Data:** CoinGecko · GeckoTerminal · Jupiter · DexScreener · RugCheck · Helius
- **Storage and alerts:** Supabase · Telegram
- **Tests and CI:** node:test · Playwright · ESLint · GitHub Actions
- **Hosting:** Vercel

---

## Project layout

```text
SolChrome/
├─ solchrome/
│  ├─ app/          pages and API routes
│  ├─ components/   the interface
│  ├─ hooks/        polling and live prices
│  ├─ lib/          estimates, whales, safety, alerts, with their tests
│  ├─ e2e/          browser tests
│  ├─ docs/         API notes, limitations, threat model
│  ├─ scripts/      Telegram webhook setup
│  └─ supabase-*.sql  database setup
├─ .github/         CI and the alert schedule
└─ LICENSE
```

---

## Run it locally

Needs Node.js 20.9 or later.

```bash
git clone https://github.com/Gidimo20/SolChrome && cd SolChrome/solchrome
npm ci
cp .env.example .env.local    # add your keys
npm run dev             # http://localhost:3000
```

| Variable | Needed for |
| --- | --- |
| `COINGECKO_PRO_API_KEY` or `COINGECKO_DEMO_API_KEY` | Tokens, pools, trending and whales. Whales need a plan with the pool megafilter |
| `HELIUS_API_KEY` | Wallet history (optional) |
| `JUPITER_API_KEY` | Higher Jupiter limits (recommended: each estimate takes up to nine quotes) |
| `SOLCHROME_NETWORK_COST_USD` | Default network fees for both swaps. `0.05` if blank |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Chat |
| `SUPABASE_SERVICE_ROLE_KEY` | Reality check scoreboard and Telegram alerts (server only) |

Run every check CI runs. Browser tests use your installed Chrome:

```bash
npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e
```

<details>
<summary><b>Set up the Reality check scoreboard</b></summary>

1. In the Supabase SQL editor, run `supabase-reality-check.sql`.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the server, then redeploy.
3. Open the Arbitrage page and let the radar run: each complete $1,000 check is counted.

</details>

<details>
<summary><b>Set up chat</b></summary>

1. In the Supabase SQL editor, run `supabase-chat.sql`, then `supabase-chat-moderation.sql`.
2. To require sign-in, also run `supabase-chat-auth.sql`, add `{{ .Token }}` to the Magic Link and Confirm signup email templates, and set `CHAT_REQUIRE_SIGN_IN=true`.

</details>

<details>
<summary><b>Set up Telegram alerts</b></summary>

1. Create a bot with @BotFather and fill in the Telegram settings, `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` from `.env.example`.
2. Run `supabase-alerts.sql` in Supabase.
3. After deploying, run `npm run live:telegram-webhook -- https://your-site`.
4. In GitHub, add the variable `SITE_URL` and the secret `CRON_SECRET`. The schedule runs from `main`.

</details>

<details>
<summary><b>Optional extras</b></summary>

- **Shared rate limits:** run `supabase-rate-limits.sql` in Supabase. Until then, each server counts separately.
- **Contact address:** set `NEXT_PUBLIC_CONTACT_EMAIL`, then redeploy. It appears on the Terms and Privacy pages.

</details>

---

## What's next

| What | Why |
| --- | --- |
| Turn on Telegram alerts and chat sign-in | Both are built and waiting on settings |
| Professional review of the legal pages | They are drafts |
| Simulate both swaps as one transaction | Prices moving between the swaps is the largest risk estimates leave out |

---

## How it was built

AI-assisted: the current version's code, tests and docs were written with Claude Code (Anthropic) under the contributors' direction, building on the project's earlier app.

Data from CoinGecko, GeckoTerminal, DexScreener, Jupiter, RugCheck and Helius. Research software, not financial advice.

## License

[MIT](LICENSE)

---

<div align="center">

**See the spread. Know the catch.**

</div>

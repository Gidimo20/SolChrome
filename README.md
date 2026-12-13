<div align="center">

<img src="solchrome/app/icon.svg" alt="SolChrome logo" width="72" />

# SolChrome

**Solana market research that shows you the spread, and what it would really cost you.**

Real order books. Fees included. Missing data never shown as good news.

[![CI](https://github.com/Gidimo20/SolChrome/actions/workflows/solchrome-ci.yml/badge.svg?branch=main)](https://github.com/Gidimo20/SolChrome/actions/workflows/solchrome-ci.yml)
[![Tests](https://img.shields.io/badge/tests-104%20passing-22C55E?style=flat)](#tested-not-claimed)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Live](https://img.shields.io/badge/live-solchrome.vercel.app-000000?style=flat)](https://solchrome.vercel.app)
[![Read only](https://img.shields.io/badge/wallet-view%20only-2F6D16?style=flat)](#trust-model)

**[Live app](https://solchrome.vercel.app/app)** · **[Docs](https://solchrome.vercel.app/docs)** · **[Try it in 90 seconds](#try-it-in-90-seconds)** · **[How an estimate works](#how-an-estimate-works)** · **[Limitations](solchrome/docs/LIMITATIONS.md)**

</div>

![SolChrome comparing exchange prices for a token and showing the estimated result after fees](solchrome/public/screenshot-dark.png)

---

## The problem

A token can show a different price on every exchange and pool, and the gap looks like
free money. Usually it isn't. The last traded price says nothing about how much you can
actually buy there, fees apply on both sides, and some gaps come from a stale feed, a
fake pool, or a different token with the same ticker.

Most dashboards show the gap and stop there.

## What SolChrome does

For the trade size you choose, it walks the real order books, subtracts trading fees and
shows what is left, even when the answer is a loss:

```text
compared:     11 exchange order books · Jupiter routes · Solana DEX pools
subtracted:   the trading fee on each exchange side, at your own rate
left out:     transfer and withdrawal costs, network fees, delay, tax (always stated)
```

- **Your size, not the last price.** A $10,000 trade is filled level by level, so thin books show up as a worse result.
- **The same token on every side.** Listings are matched by CoinGecko coin ID, never by ticker.
- **Never an old estimate.** Order books, quotes and results are not cached, and a result that can't be refreshed is removed.
- **Large trades, read correctly.** A token sold for SOL is a sale, and wallets trading both ways are marked and hidden by default.
- **Token safety that admits gaps.** If RugCheck can't answer, you see only on-chain facts and a note on what wasn't checked.
- **Alerts that don't nag.** One alert when a token crosses your threshold, and another only after it has dropped back.

**Connecting a wallet is optional and view only. It never asks for a signature, holds funds or places a trade.**

---

## Try it in 90 seconds

**Live: [solchrome.vercel.app](https://solchrome.vercel.app)**. No account or wallet needed.

1. Open **[Markets](https://solchrome.vercel.app/markets)** and search for a token, such as `JUP`.
2. On its page, read **Arbitrage estimate**: where to buy, where to sell, and the net result on $1,000.
3. Change the trade size to `50000` and press **Recalculate** to see depth eat into the result.
4. Scroll to **Token safety** for mint and freeze authority and how much the largest accounts hold.
5. Press **Watch**, then open **[Arbitrage](https://solchrome.vercel.app/arbitrage)** to set a threshold and turn on alerts.
6. Open **[Whales](https://solchrome.vercel.app/whales)** and click a wallet to see what it holds, and what it recently gained and lost.

|        |                                                                 |
| ------ | --------------------------------------------------------------- |
| **104** | automated tests passing: 48 logic and route tests, 56 browser tests |
| **11** | exchanges with live order books                                 |
| **5%** | widest pool gap shown; anything wider is treated as bad data    |
| **0**  | signatures requested, funds held or trades placed               |

Or check the live system from a terminal:

```bash
curl -s "https://solchrome.vercel.app/api/asset-markets?coinId=jupiter-exchange-solana&mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&tradeSizeUsd=1000" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(r.executionEstimate,r.dexCexEstimate,r.warnings)})'
```

---

## Contents

- [Seen on live data](#seen-on-live-data)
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

Measured on 2026-12-13 against real providers, not sample data. Net results after a 0.10% fee on each exchange side:

| Token | Order books read | Best result on $1,000 | Best result on $50,000 |
| --- | --- | --- | --- |
| **SOL** | 17 | **−$0.68** · Jupiter → Gate | **−$39.15** · Jupiter → Binance |
| **JUP** | 9 | **−$1.44** · Jupiter → Binance | **−$259.50** · Jupiter → Binance |
| **WIF** | 10 to 11 | **−$1.96** · Jupiter → KuCoin | **−$500.72** · Bitget → KuCoin |
| **BONK** | 10 to 11 | **−$2.44** · Jupiter → Gate | **−$547.35** · Binance → Jupiter |

None of them made money, and size made each one worse. That is the normal state of a
liquid market, and the reason SolChrome shows net results instead of gaps.

In the same check, every large trade in the monitored pools came from two wallets buying and
selling the same tokens in nearly equal amounts. All were marked as two-way and hidden by default.

---

## Data sources in use

| Source | What SolChrome uses it for | Code |
| --- | --- | --- |
| **CoinGecko and GeckoTerminal** | Token identity, prices, charts, exchange listings, pools, trades and search | [`lib/coingecko.ts`](solchrome/lib/coingecko.ts) |
| **Exchange order books** | Depth from Binance, OKX, Bybit, Coinbase, Gate, KuCoin, MEXC, Bitget, HTX, Bitstamp and Kraken, through public endpoints | [`api/asset-markets`](solchrome/app/api/asset-markets/route.ts) |
| **Jupiter** | Swap quotes for the DEX side of an estimate. Quotes only, never a transaction | [`lib/arbitrage.ts`](solchrome/lib/arbitrage.ts) |
| **DexScreener** | The deepest pool on each DEX | [`api/markets`](solchrome/app/api/markets/route.ts) |
| **RugCheck and Solana RPC** | Risk flags, with plain on-chain facts when RugCheck can't answer | [`lib/scan.ts`](solchrome/lib/scan.ts) |
| **Solana RPC** | Wallet balances | [`lib/holdings.ts`](solchrome/lib/holdings.ts) |
| **Helius** | Wallet history, and wallet labels on plans that include them | [`lib/wallet.ts`](solchrome/lib/wallet.ts) |
| **Binance stream** | Live prices in the browser | [`hooks/useLivePrice.ts`](solchrome/hooks/useLivePrice.ts) |
| **Supabase, Telegram** | Chat, and alerts that work with the site closed | [`lib/alert-store.ts`](solchrome/lib/alert-store.ts) |

How each one really behaves, quirks included: [API notes](solchrome/docs/API_NOTES.md).

---

## How an estimate works

1. **Find the listings.** CoinGecko returns every exchange listing for that exact coin ID. Stale, anomalous and very quiet ones are dropped.
2. **Read the books.** Each remaining order book is fetched fresh. Any more than 10% from the median price is thrown out.
3. **Exchange to exchange.** Buy down the asks on one, sell into the bids on another, only between books in the same quote currency.
4. **Jupiter and exchange.** Quote the swap through Jupiter on one side and walk an order book on the other.
5. **Take off fees.** 0.10% per exchange side unless you set your own.

```text
net = what the sale brings in − what the purchase cost − exchange trading fees
```

USD, USDT and USDC count as one dollar. FDUSD and BUSD are left out because their small discount created profits that weren't real.

---

## Architecture

```mermaid
flowchart LR
  V[Visitor's browser] -->|pages| N[Next.js on Vercel]
  V -->|live price| B[Binance stream]
  N --> L{Rate limit}
  L --> R[API routes]
  R --> P[Pure logic in lib/]
  R --> M[CoinGecko · exchanges · Jupiter · DexScreener]
  R --> S[RugCheck · Solana RPC · Helius]
  R --> D[(Supabase: chat and alerts)]
  G[GitHub Actions, every 10 minutes] -->|secret| R
  R --> T[Telegram]
```

API keys stay on the server. The sums live in [`solchrome/lib/`](solchrome/lib) with no network access, so they can be tested directly.

---

## The lines that hold the line

- **No stale estimates.** Results are sent with `no-store`, so neither the server, the CDN nor the browser keeps one.
- **No mixed-up tokens.** A listing whose coin ID differs is never compared, whatever its ticker says.
- **No silent gaps.** Missing figures show as "—" or "Not reported", never as zero or safe.
- **No duplicate alerts.** A crossing is recorded before the message is sent, so a crash can't send it twice.
- **No duplicate posts.** Each chat message carries its own ID, so a retry can't create a second copy.
- **No faked reports.** A guest's report counts once per connection, whatever the browser claims.
- **No public alert data.** The alerts table is closed to the public database key.

---

## Tested, not claimed

**104 automated tests pass**: 48 logic and route tests (`npm test`) and 56 browser tests
(`npm run test:e2e`, desktop and phone). CI runs them on every push, with lint, typecheck and the
production build. They need no keys, and the network is faked so results don't depend on providers being up.

| Proof | Test |
| --- | --- |
| An estimate is never stored by a cache | `an arbitrage estimate is never stored by a cache` ([`market-routes`](solchrome/lib/market-routes.test.ts)) |
| A result that can't be refreshed disappears | `an estimate is removed when it can no longer be refreshed` ([`e2e`](solchrome/e2e/app.spec.ts)) |
| Thin books are refused, not guessed | `buying walks up the asks and refuses a book that is too thin` ([`arbitrage`](solchrome/lib/arbitrage.test.ts)) |
| Quote currencies are never mixed | `execution estimate never mixes quote currencies` |
| Selling a token for SOL is a sell | `a token swapped for SOL is a sell of the token, not a buy of SOL` ([`whales`](solchrome/lib/whales.test.ts)) |
| Telegram sends once per crossing, and `/stop` deletes | `Telegram alerts: subscribe, one alert per crossing, then /stop` ([`alerts-routes`](solchrome/lib/alerts-routes.test.ts)) |
| Alerts arrive on Android-style browsers | `an alert still arrives where only service workers may notify, as on Android` |
| Email sign-in works from code to sign-out | `email sign-in: send a code, verify it, post as that person, sign out` ([`chat-routes`](solchrome/lib/chat-routes.test.ts)) |
| One guest can't report twice | `a guest cannot report twice by inventing a new browser ID` |

---

## Engineering decisions

- **Order books over last prices.** A last trade can be minutes old and one token deep.
- **Show the loss.** Most estimates are slightly negative. Hiding that would make the tool useless.
- **Skip rather than guess.** No verified decimals, depth or coin ID means no estimate, with the reason shown.
- **Fall back honestly.** The on-chain safety check is labelled as less complete than RugCheck's.
- **Server-side keys only.** The browser never sees a provider key or talks to the database directly.
- **Few dependencies.** Next.js and React are the only ones at runtime.

---

## What works today, what needs setup

| Feature | State |
| --- | --- |
| Prices, charts, search, estimates, pools, whales, wallet history | Works with a CoinGecko key, plus a Helius key for wallet history |
| Browser alerts | Work while the site is open |
| Chat | Posting and reactions work after `supabase-chat.sql`; reporting also needs `supabase-chat-moderation.sql` |
| Telegram alerts, chat sign-in, Binance network check | Built, and off until their settings are added |
| Shared rate limits | Work after `supabase-rate-limits.sql`; until then each server counts separately |
| Wallet labels | Need a Helius plan that includes them |
| Terms and privacy pages | Drafts that need professional review |

---

## Trust model

- **No key here can move funds.** There are no trading keys.
- **Wallet connection is view only.** The app reads your public address and has no code that asks for a signature. A browser test checks that only connect and disconnect are ever called.
- **Data providers can be wrong.** Filters catch stale, distant and implausible prices, not every bad one.
- **Estimates are snapshots.** Prices can move before you act, and transfers take time.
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
| `/token/:mint` | Chart, estimate, exchange prices, DEX pools, safety and large trades |
| [`/whales`](https://solchrome.vercel.app/whales) | Trades of $100,000 or more, grouped by wallet |
| `/wallet/:address` | What a wallet holds, and what it recently gained and lost |
| [`/scanner`](https://solchrome.vercel.app/scanner) | Token safety check |
| [`/community`](https://solchrome.vercel.app/community) | Public chat |
| [`/docs`](https://solchrome.vercel.app/docs) · [`/status`](https://solchrome.vercel.app/status) | How it works, and what is up right now |

---

## Tech stack

- **App:** Next.js 15 · React 19 · TypeScript · Tailwind CSS
- **Data:** CoinGecko · GeckoTerminal · Jupiter · DexScreener · RugCheck · Helius · 11 public exchange APIs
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
cp .env.example .env    # add your keys
npm run dev             # http://localhost:3000
```

| Variable | Needed for |
| --- | --- |
| `COINGECKO_PRO_API_KEY` or `COINGECKO_DEMO_API_KEY` | Tokens, pools, trending and whales. Whales need a plan with the pool megafilter |
| `HELIUS_API_KEY` | Wallet history (optional) |
| `JUPITER_API_KEY` | Higher Jupiter limits (optional) |
| `SOLCHROME_CEX_TAKER_FEE_BPS` | Default trading fee. `10` means 0.10% per side |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Chat |
| `BINANCE_API_KEY`, `BINANCE_API_SECRET` | Binance network check. Read-only, never trading or withdrawal rights |

Run every check CI runs. Browser tests use your installed Chrome:

```bash
npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e
```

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
| Withdrawal fees and deposit status per exchange | The largest cost estimates still leave out |

---

## How it was built

AI-assisted: the current version's code, tests and docs were written with Claude Code (Anthropic) under the contributors' direction, building on the project's earlier app.

Data from CoinGecko, GeckoTerminal, DexScreener, Jupiter, RugCheck, Helius and the listed exchanges. Research software, not financial advice.

## License

[MIT](LICENSE)

---

<div align="center">

**See the spread. Know the catch.**

</div>

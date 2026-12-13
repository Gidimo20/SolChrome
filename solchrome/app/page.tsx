import Link from 'next/link';
import LiveStrip from '@/components/LiveStrip';
import SiteFrame from '@/components/SiteFrame';
import { alertsConfig } from '@/lib/alert-store';

// Telegram is only promised when this server can deliver it.
const alertKind = alertsConfig() ? 'browser or Telegram alert' : 'browser alert';

const features = [
  ['Arbitrage estimates', 'Walk real order books on exchanges and compare them with Jupiter routes, for the trade size you choose.', '/arbitrage'],
  ['Whale activity', 'See large buys and sells in busy Solana pools, grouped by wallet, with stablecoin swaps removed.', '/whales'],
  ['Token safety', 'Check mint and freeze authority, holder concentration and RugCheck risk flags before you touch a token.', '/scanner'],
  ['Markets', 'Search Solana tokens and tokenized stocks, ETFs and commodities by name, ticker or mint address.', '/markets'],
  ['Wallet history', 'Open any wallet from a whale trade to see what it recently gained and lost.', '/whales'],
  ['Watchlist alerts', 'Watch up to five tokens and get a ' + alertKind + ' when the estimated profit passes your threshold.', '/arbitrage'],
];
const steps = [
  ['Find', 'Search any indexed Solana token, or start from the market radar.'],
  ['Compare', 'Open its page to see the chart, DEX pools, exchange prices and estimated result.'],
  ['Watch', 'Add up to five tokens and get a ' + alertKind + ' when your threshold is met.'],
];
const questions = [
  ['Does SolChrome trade for me?', 'No. It never connects to a wallet or places an order. It shows estimates so you can decide.'],
  ['Are the opportunities guaranteed?', 'No. Prices move, books change, and transfer and withdrawal costs are not included. A small estimated profit can easily become a loss.'],
  ['Do I need an account?', 'No. Your watchlist is stored in your own browser.'],
  ['Which tokens are covered?', 'Tokens with data indexed by CoinGecko. It is not a list of every mint on Solana.'],
];

export default function Landing() {
  return <SiteFrame>
    <section className="hero">
      <span className="eyebrow">Solana market intelligence</span>
      <h1>See the spread.<em>Know the catch.</em></h1>
      <p>Compare Solana prices across DEXs and exchanges, follow large trades and check token risks, with the costs left out clearly stated.</p>
      <div className="row"><Link className="btn primary" href="/app">Open the app</Link><Link className="btn" href="/docs">How estimates work</Link></div>
    </section>
    <LiveStrip />
    {['dark', 'light'].map(theme => <picture key={theme} className={'shot ' + theme}>
      <source media="(max-width: 600px)" srcSet={'/screenshot-' + theme + '-phone.png'} width={780} height={1300} />
      <img src={'/screenshot-' + theme + '.png'} width={1280} height={800} loading="lazy" alt="SolChrome comparing exchange prices and showing the estimated result after fees" />
    </picture>)}
    <section className="section" id="features"><h2>What you can do</h2><div className="cards">
      {features.map(([title, text, href]) => <article className="panel" key={title}><h3>{title}</h3><p className="muted">{text}</p><p><Link href={href}>Open →</Link></p></article>)}
    </div></section>
    <section className="section" id="how"><h2>How it works</h2><div className="cards">
      {steps.map(([title, text], index) => <article className="panel" key={title}><span className="eyebrow">Step {index + 1}</span><h3>{title}</h3><p className="muted">{text}</p></article>)}
    </div></section>
    <section className="section"><h2>Where the data comes from</h2>
      <p className="muted">CoinGecko and GeckoTerminal for tokens, pools and trades. Public order books from supported exchanges. Jupiter for route quotes, DexScreener for pool pairs, RugCheck and Solana RPC for safety checks, and Helius for wallet history.</p></section>
    <section className="section"><h2>What it does not do</h2>
      <p className="muted">It does not trade, hold funds or promise profit. Estimates leave out transfer and withdrawal fees, deposit availability, network fees, delay and tax.</p></section>
    <section className="section" id="questions"><h2>Questions</h2>{questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p className="muted">{answer}</p></details>)}</section>
    <section className="section hero"><h2>Start with any token</h2><div className="row"><Link className="btn primary" href="/markets">Browse markets</Link></div></section>
  </SiteFrame>;
}

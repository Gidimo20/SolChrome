import Link from 'next/link';
import Attribution from '@/components/Attribution';
import Icon from '@/components/Icon';
import { HeroEstimate, MarketPeek, Ticker, WhalePeek } from '@/components/Landing';
import SiteFrame from '@/components/SiteFrame';
import { alertsConfig } from '@/lib/alert-store';

// Telegram is only promised when this server can deliver it.
const alertKind = alertsConfig() ? 'browser or Telegram alert' : 'browser alert';

const sources = ['CoinGecko', 'Jupiter', 'Raydium', 'Orca', 'Meteora', 'PumpSwap', 'Manifest', 'HumidiFi', 'BisonFi', 'ZeroFi', 'DexScreener', 'RugCheck', 'Helius'];
// An example with round numbers. It is labelled as one on the page.
const example: Array<[string, string, number, string]> = [
  ['Price gap you see', '0.60% between two DEX pools', 6, ''],
  ['Price impact', 'Your own swap moves the pool against you', -1.8, 'cost'],
  ['Pool fees', 'Charged by the pool on each swap', -2, 'cost'],
  ['Network fees', 'Base and priority fees for two swaps', -0.05, 'cost'],
  ['SolChrome’s estimate', 'What our numbers show you', 2.15, 'sum'],
  ['Price moves before you land', 'Slippage, MEV and failed transactions', -2.95, 'cost'],
  ['What you would keep', 'The gap was real. The profit was not.', -0.8, 'sum'],
];
const steps = [
  ['Find', 'Search any indexed Solana token, or start from the market radar.'],
  ['Compare', 'Open its page to see the chart, DEX pools and estimated result.'],
  ['Watch', 'Add up to five tokens and get a ' + alertKind + ' when your threshold is met.'],
];
const does = ['Reads public prices, pools and balances', 'Matches tokens by mint address, never by ticker', 'Says when data is missing', 'Shows which costs are not counted'];
const doesNot = ['Hold your funds or keys', 'Trade without your approval in your wallet', 'Promise a profit', 'Need an account to use'];
const questions = [
  ['Does it use centralized exchanges?', 'No. Arbitrage estimates compare Solana DEXs only, using Jupiter quotes limited to one DEX at a time.'],
  ['Does SolChrome trade for me?', 'Not on its own. When a route shows a profit you can press “Make this trade”, which puts both swaps in one transaction for you to approve in your wallet.'],
  ['Is it safe to connect my wallet?', 'Connecting only shares your public address. SolChrome asks for a signature only after you press “Make this trade”, and never for a message signature or your recovery phrase. If a page ever asks for that, close it.'],
  ['Are the opportunities guaranteed?', 'No. Prices move, books change, and an estimate is only a snapshot. A small estimated profit can easily disappear before you trade.'],
  ['Do I need an account?', 'No. Your watchlist is stored in your own browser.'],
  ['Which tokens are covered?', 'Estimates work for any Solana mint that two of the quoted DEXs can trade. Search, charts and listings come from CoinGecko, which does not list every mint.'],
];
const dollars = (value: number) => (value < 0 ? '−$' : '$') + Math.abs(value).toFixed(2);

export default function Landing() {
  return <SiteFrame>
    <Ticker />
    <section className="hero split-hero">
      <div><span className="eyebrow">Solana market intelligence</span>
        <h1>See the spread.<em>Know the catch.</em></h1>
        <p>Compare prices across Solana DEXs, follow large trades and check token risks, with the costs left out clearly stated.</p>
        <div className="row"><Link className="btn primary" href="/app">Open the app</Link><Link className="btn" href="/docs">How estimates work</Link></div></div>
      <HeroEstimate />
    </section>
    <section className="sources" aria-label="Data sources"><h2>Reads public data from</h2><ul>{sources.map(name => <li key={name}>{name}</li>)}</ul><p className="small muted">These are data sources, not partners or sponsors.</p><Attribution /></section>

    <section className="section" id="costs"><div className="section-head"><h2>The gap you see is not what you keep</h2><p>A price gap between two DEX pools looks like free money. Here is an example of where it goes on a $1,000 trade.</p></div>
      <div className="panel costs"><span className="tag">Example numbers, not live</span>
        <ol>{example.map(([title, note, value, kind]) => <li key={title} className={kind}><span><strong>{title}</strong><small>{note}</small></span><i aria-hidden="true"><b style={{ width: Math.abs(value) / 6 * 100 + '%' }} className={value < 0 ? 'minus' : ''} /></i><span className={'amount ' + (value < 0 ? 'down' : '')}>{dollars(value)}</span></li>)}</ol>
      </div></section>

    <section className="section" id="features"><div className="section-head"><h2>What you can do</h2><p>Six tools that share one idea: show the number, then show what could be wrong with it.</p></div>
      <div className="bento">
        <article className="panel wide"><div><Icon name="arbitrage" size={22} /><h3>Arbitrage estimates</h3><p className="muted">Quote a buy on one Solana DEX and a sell on another, for the trade size you choose.</p><Link href="/arbitrage">Open arbitrage →</Link></div>
          {['dark', 'light'].map(theme => <picture key={theme} className={'shot ' + theme}>
            <source media="(max-width: 600px)" srcSet={'/screenshot-' + theme + '-phone.png'} width={780} height={1300} />
            <img src={'/screenshot-' + theme + '.png'} width={1280} height={800} loading="lazy" alt="SolChrome comparing Solana DEX prices and showing the estimated result after fees" />
          </picture>)}</article>
        <article className="panel third"><Icon name="whales" size={22} /><h3>Whale activity</h3><p className="muted">Large buys and sells in busy Solana pools, grouped by wallet.</p><WhalePeek /><Link href="/whales">See large trades →</Link></article>
        <article className="panel"><Icon name="scanner" size={22} /><h3>Token safety</h3><p className="muted">What gets checked before you touch a token.</p>
          <ul className="peek">{['Can more tokens be created?', 'Can your tokens be frozen?', 'Do a few wallets hold most of it?'].map(text => <li key={text}>{text}</li>)}</ul><Link href="/scanner">Scan a token →</Link></article>
        <article className="panel"><Icon name="markets" size={22} /><h3>Markets</h3><p className="muted">Solana tokens and tokenized stocks, ETFs and commodities.</p><MarketPeek /><Link href="/markets">Browse markets →</Link></article>
        <article className="panel"><Icon name="wallet" size={22} /><h3>Any wallet</h3><p className="muted">See what a wallet holds, and what it recently gained and lost. Connect yours or paste any address.</p><Link href="/whales">Pick one from a whale trade →</Link></article>
        <article className="panel"><Icon name="bell" size={22} /><h3>Watchlist alerts</h3><p className="muted">Watch up to five tokens and get a {alertKind} when the estimated profit passes your threshold.</p><Link href="/arbitrage">Set up a watchlist →</Link></article>
      </div></section>

    <section className="section" id="how"><div className="section-head"><h2>How it works</h2></div><ol className="steps">
      {steps.map(([title, text], index) => <li key={title}><span className="step-number" aria-hidden="true">{index + 1}</span><h3>{title}</h3><p className="muted">{text}</p></li>)}
    </ol></section>

    <section className="section"><div className="section-head"><h2>What it does, and what it never does</h2></div><div className="pair">
      {([['It does', does, 'check'], ['It never does', doesNot, 'cross']] as const).map(([title, list, icon]) => <div className="panel" key={title}><h3>{title}</h3><ul className={'ticks ' + icon}>{list.map(text => <li key={text}><Icon name={icon} size={16} />{text}</li>)}</ul></div>)}
    </div></section>

    <section className="section questions" id="questions"><div className="section-head"><h2>Questions</h2><p>More detail is in the <Link href="/docs">docs</Link>.</p></div><div>{questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p className="muted">{answer}</p></details>)}</div></section>

    <section className="section closing"><h2>Start with any token</h2><p>No account needed. Nothing is signed unless you choose to trade.</p><div className="row"><Link className="btn primary" href="/markets">Browse markets</Link><Link className="btn" href="/app">Open the dashboard</Link></div></section>
  </SiteFrame>;
}

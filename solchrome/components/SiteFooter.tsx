import Link from 'next/link';
import Brand from './Brand';

const repo = 'https://github.com/Gidimo20/SolChrome';
const columns: Array<[string, Array<[string, string]>]> = [
  ['Product', [['Overview', '/app'], ['Arbitrage', '/arbitrage'], ['Markets', '/markets'], ['Whale activity', '/whales'], ['Token scanner', '/scanner']]],
  ['Resources', [['How it works', '/docs'], ['Service status', '/status'], ['Questions', '/#questions'], ['Source code ↗', repo]]],
  ['Legal', [['Terms', '/terms'], ['Privacy', '/privacy'], ['Risk', '/risk']]],
  ['Community', [['Community chat', '/community'], ['GitHub ↗', repo], ['Report a problem ↗', repo + '/issues']]],
];
const item = ([label, href]: [string, string]) => href.startsWith('http') ? <a href={href} target="_blank" rel="noreferrer">{label}</a> : <Link href={href}>{label}</Link>;

export default function SiteFooter() {
  return <footer className="site-foot">
    <div className="foot-top">
      <div className="foot-about"><Brand /><p>Solana prices, large trades and token risks, with the costs stated.</p></div>
      {columns.map(([title, links]) => <nav key={title} aria-label={title}><h2>{title}</h2><ul>{links.map(link => <li key={link[0]}>{item(link)}</li>)}</ul></nav>)}
    </div>
    <p className="foot-risk">SolChrome is research software, not financial advice. Estimates can be wrong or out of date by the time you act, and crypto can lose all its value. SolChrome never holds funds or trades on its own.</p>
    <div className="foot-end"><span>© 2026 SolChrome contributors</span><a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Market data by CoinGecko ↗</a><span>Open source, MIT license</span></div>
  </footer>;
}

export function AppFooter() {
  return <footer className="app-foot"><span>Research only, not financial advice · <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Market data by CoinGecko ↗</a></span>
    <nav aria-label="Footer"><Link href="/docs">Help</Link><Link href="/status">Status</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/risk">Risk</Link><a href={repo} target="_blank" rel="noreferrer">GitHub ↗</a></nav></footer>;
}

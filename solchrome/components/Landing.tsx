'use client';
// The parts of the landing page that show live data. Each copes on its own when a feed is down.
import Link from 'next/link';
import { useState } from 'react';
import Icon from './Icon';
import { TokenIcon } from './Overview';
import Sparkline from './Sparkline';
import { useOverview } from '@/hooks/useOverview';
import { usePolling } from '@/hooks/usePolling';
import { useWhales } from '@/hooks/useWhales';
import { bestEstimate, fetchAssetMarkets, type Estimate } from '@/lib/estimates';
import { compactUsd, money, percent, usd } from '@/lib/format';
import { NATIVE_SOL } from '@/lib/wallet';

export function Ticker() {
  const { tokens } = useOverview();
  const [paused, setPaused] = useState(false);
  if (!tokens) return <div className="ticker" aria-hidden="true" />;
  const row = (copy: boolean) => <ul aria-hidden={copy || undefined}>{tokens.slice(0, 14).map(token => <li key={token.mint}><Link href={'/token/' + token.mint} prefetch={false} tabIndex={copy ? -1 : undefined}>
    <strong>{token.symbol}</strong> {usd(token.priceUsd)} <span className={(token.change24hPct ?? 0) >= 0 ? 'up' : 'down'}>{percent(token.change24hPct)}</span></Link></li>)}</ul>;
  return <div className={'ticker' + (paused ? ' paused' : '')} role="region" aria-label="Solana token prices, 24 hour change">
    <div className="ticker-view"><div className="ticker-track">{row(false)}{row(true)}</div></div>
    <button type="button" className="btn icon-btn" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play price ticker' : 'Pause price ticker'}><Icon name={paused ? 'play' : 'pause'} size={14} /></button>
  </div>;
}

const choices = [
  { symbol: 'SOL', coinId: 'solana', mint: NATIVE_SOL },
  { symbol: 'JUP', coinId: 'jupiter-exchange-solana', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { symbol: 'BONK', coinId: 'bonk', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
];

export function HeroEstimate() {
  const [token, setToken] = useState(choices[0]);
  const [size, setSize] = useState(1000);
  const [result, setResult] = useState<{ estimate: Estimate | null; at: string } | null>(null);
  const [failed, setFailed] = useState(false);
  usePolling(async current => {
    try {
      const data = await fetchAssetMarkets(token.coinId, token.mint, size, undefined, 10);
      if (current()) { setResult({ estimate: bestEstimate(data), at: new Date().toLocaleTimeString() }); setFailed(false); }
    } catch { if (current()) { setResult(null); setFailed(true); } }
  }, 60_000, token.mint + size);
  const change = (next: () => void) => { setResult(null); setFailed(false); next(); };
  const estimate = result?.estimate;
  return <section className="panel hero-card" aria-label="Live estimate">
    <div className="row between"><h2>Try it live</h2><span className="tag">{result ? 'Checked ' + result.at : failed ? 'Unavailable' : 'Checking…'}</span></div>
    <div className="choice" role="group" aria-label="Token">{choices.map(item => <button type="button" key={item.mint} className={'btn sm' + (token === item ? ' active' : '')} aria-pressed={token === item} onClick={() => token !== item && change(() => setToken(item))}>{item.symbol}</button>)}</div>
    <div className="choice" role="group" aria-label="Trade size">{[100, 1000, 10000].map(value => <button type="button" key={value} className={'btn sm' + (size === value ? ' active' : '')} aria-pressed={size === value} onClick={() => size !== value && change(() => setSize(value))}>${value.toLocaleString('en-US')}</button>)}</div>
    <div className="hero-result">{estimate ? <>
      <dl>
        <div><dt>Buy on</dt><dd>{estimate.buy}</dd></div><div><dt>Sell on</dt><dd>{estimate.sell}</dd></div>
        <div><dt>Before fees</dt><dd>{money(estimate.gross)}</dd></div>
        {estimate.net !== null && <div><dt>Trading fees</dt><dd>{money(estimate.net - estimate.gross)}</dd></div>}
        <div className="total"><dt>{estimate.net === null ? 'Before fees' : 'Estimated result'}</dt><dd className={(estimate.net ?? estimate.gross) > 0 ? 'up' : 'down'}>{money(estimate.net ?? estimate.gross)}</dd></div>
      </dl>
      <p className="small muted">Best route found across the order books we could read. Withdrawal and network costs come on top.</p>
    </> : <p className="muted">{failed ? 'Prices could not be read just now. Open the app to try another token.' : result ? 'No route could be compared right now.' : 'Reading live order books…'}</p>}</div>
    <Link className="btn" href={'/token/' + token.mint}>See the full {token.symbol} comparison</Link>
  </section>;
}

export function WhalePeek() {
  const { whales, failed } = useWhales();
  return whales?.length ? <ul className="peek">{whales.slice(0, 3).map(trade => <li key={trade.wallet + trade.signature + trade.direction}><span><b className={trade.direction === 'BUY' ? 'up' : 'down'}>{trade.direction === 'BUY' ? 'Bought' : 'Sold'}</b> {trade.tokenSymbol}</span><strong>{compactUsd(trade.totalUsd)}</strong></li>)}</ul>
    : <p className="peek-note">{failed ? 'The live feed is unavailable right now.' : whales ? 'No trade above $100,000 right now.' : 'Loading recent trades…'}</p>;
}

export function MarketPeek() {
  const { tokens, error } = useOverview();
  return tokens ? <ul className="peek">{tokens.slice(0, 3).map(token => <li key={token.mint}><span className="asset"><TokenIcon token={token} /><strong>{token.symbol}</strong></span><Sparkline values={token.week} up={token.week[token.week.length - 1] >= token.week[0]} /><span>{usd(token.priceUsd)}</span></li>)}</ul>
    : <p className="peek-note">{error || 'Loading prices…'}</p>;
}

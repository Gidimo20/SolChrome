'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import PriceChart from './PriceChart';
import Sparkline from './Sparkline';
import { useOverview } from '@/hooks/useOverview';
import { useWhales } from '@/hooks/useWhales';
import { compactUsd, percent, shortAddress, usd } from '@/lib/format';
import { treemap, type TopToken } from '@/lib/tokens';
import { NATIVE_SOL } from '@/lib/wallet';
import type { WhaleActivity } from '@/lib/whales';

const tone = (value: number | null) => value == null || value === 0 ? '' : value > 0 ? 'up' : 'down';
const ago = (timestamp: string | null) => {
  const minutes = timestamp ? Math.round((Date.now() - new Date(timestamp).getTime()) / 60_000) : NaN;
  return !Number.isFinite(minutes) ? '' : minutes < 1 ? 'just now' : minutes < 60 ? minutes + 'm ago' : minutes < 1440 ? Math.round(minutes / 60) + 'h ago' : Math.round(minutes / 1440) + 'd ago';
};
const biggestMove = (tokens: TopToken[]) => tokens.filter(token => token.change24hPct !== null).sort((a, b) => Math.abs(b.change24hPct!) - Math.abs(a.change24hPct!));

export function TokenIcon({ token }: { token: { image?: string | null; symbol: string } }) {
  return token.image ? <img src={token.image} alt="" loading="lazy" /> : <span className="avatar">{token.symbol.slice(0, 2) || '?'}</span>;
}

function Summary({ tokens, whales, failed }: { tokens: TopToken[] | null; whales: WhaleActivity[] | null; failed: boolean }) {
  const sol = tokens?.find(token => token.mint === NATIVE_SOL), mover = tokens && biggestMove(tokens)[0], whale = whales?.[0];
  return <div className="stats four" aria-label="Market summary">
    <div className="stat"><span className="muted small">SOL price</span><strong>{usd(sol?.priceUsd)}</strong><span className={'small ' + tone(sol?.change24hPct ?? null)}>{percent(sol?.change24hPct)} 24h</span></div>
    <div className="stat"><span className="muted small">SOL traded in 24h</span><strong>{compactUsd(sol?.volume24hUsd)}</strong><span className="small muted">All venues CoinGecko tracks</span></div>
    <div className="stat"><span className="muted small">Biggest move, top tokens</span><strong>{mover ? <Link href={'/token/' + mover.mint}>{mover.symbol}</Link> : '—'}</strong><span className={'small ' + tone(mover?.change24hPct ?? null)}>{percent(mover?.change24hPct)} 24h</span></div>
    <div className="stat"><span className="muted small">Latest whale trade</span><strong>{whale ? compactUsd(whale.totalUsd) : whales ? 'None right now' : '—'}</strong>
      <span className="small muted">{whale ? (whale.direction === 'BUY' ? 'Bought ' : 'Sold ') + whale.tokenSymbol + ' · ' + ago(whale.timestamp) : failed ? 'Feed unavailable' : ''}</span></div>
  </div>;
}

function LiveFeed({ tokens, whales, failed }: { tokens: TopToken[] | null; whales: WhaleActivity[] | null; failed: boolean }) {
  const [view, setView] = useState('all');
  const moves = tokens ? biggestMove(tokens).filter(token => Math.abs(token.change24hPct!) >= 5).slice(0, 8) : [];
  const trades = (whales || []).slice(0, 8);
  const rows = [
    ...(view === 'moves' ? [] : trades.map(trade => ({ key: trade.wallet + trade.signature + trade.direction, href: '/wallet/' + trade.wallet, mark: trade.tokenSymbol, tag: 'Whale', good: trade.direction === 'BUY',
      title: (trade.direction === 'BUY' ? 'Bought ' : 'Sold ') + compactUsd(trade.totalUsd) + ' ' + trade.tokenSymbol, detail: shortAddress(trade.wallet) + (trade.timestamp ? ' · ' + ago(trade.timestamp) : '') }))),
    ...(view === 'whales' ? [] : moves.map(token => ({ key: token.mint, href: '/token/' + token.mint, mark: token.symbol, tag: 'Price move', good: token.change24hPct! > 0,
      title: token.symbol + ' ' + percent(token.change24hPct), detail: usd(token.priceUsd) + ' · over 24h' }))),
  ].slice(0, view === 'all' ? 10 : 8);
  return <section className="panel feed">
    <div className="panel-head"><h2>Live feed</h2><Link className="small" href="/whales">All trades</Link></div>
    <div className="row" role="group" aria-label="Show">{[['all', 'All'], ['whales', 'Whales'], ['moves', 'Price moves']].map(([value, label]) =>
      <button type="button" key={value} className={'btn sm' + (view === value ? ' active' : '')} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}</div>
    {failed && view !== 'moves' && <p className="small warn">Whale trades could not be loaded.</p>}
    {rows.length ? <ul className="feed-list">{rows.map(row => <li key={row.key}><Link href={row.href} prefetch={false}>
      <span className="avatar">{row.mark.slice(0, 2)}</span><span className="feed-text"><strong>{row.title}</strong><small>{row.detail}</small></span><span className={'tag ' + (row.good ? 'good' : 'bad')}>{row.tag}</span></Link></li>)}</ul>
      : <div className="empty">{(view !== 'moves' && !whales && !failed) || (view !== 'whales' && !tokens) ? 'Nothing loaded yet.' : view === 'whales' ? 'No large trades right now.' : view === 'moves' ? 'No top token moved 5% today.' : 'Nothing notable right now.'}</div>}
  </section>;
}

function Heatmap({ tokens, tall, shape }: { tokens: TopToken[]; tall: number; shape: string }) {
  // Laid out on a board 100 wide. Volume is square-rooted, or SOL would hide everything else.
  const tiles = useMemo(() => treemap(tokens.slice(0, 16), token => Math.sqrt(token.volume24hUsd), 100, tall), [tokens, tall]);
  return <div className={'heat ' + shape}>{tiles.map(({ item, x, y, width, height }) => {
    const change = item.change24hPct, strength = Math.min(Math.abs(change ?? 0) / 10, 1) * 40;
    return <Link key={item.mint} href={'/token/' + item.mint} prefetch={false} className={'heat-tile' + (width < (tall > 60 ? 17 : 9) || height < 8 ? ' tiny' : '')} title={item.name + ': ' + usd(item.priceUsd) + ', ' + percent(change) + ' in 24h, ' + compactUsd(item.volume24hUsd) + ' traded'}
      style={{ left: x + '%', top: y / tall * 100 + '%', width: width + '%', height: height / tall * 100 + '%' }}>
      <span style={{ background: `color-mix(in srgb, var(${(change ?? 0) >= 0 ? '--accent' : '--down'}) ${strength}%, var(--raised))` }}><strong>{item.symbol}</strong><small>{percent(change, 1)}</small></span></Link>;
  })}</div>;
}

export default function Overview() {
  const { tokens, error } = useOverview();
  const { whales, failed } = useWhales();
  const waiting = <div className="empty">{error || 'Loading…'}</div>;
  return <div className="stack">
    <Summary tokens={tokens} whales={whales} failed={failed} />
    <div className="split"><PriceChart coinId="solana" title="SOL / USD" /><LiveFeed tokens={tokens} whales={whales} failed={failed} /></div>
    <section className="panel">
      <div className="panel-head"><div><h2>Market heatmap</h2><p>Larger blocks traded more in 24 hours. Green rose, red fell, grey barely moved.</p></div></div>
      {tokens ? <><Heatmap tokens={tokens} tall={35} shape="wide" /><Heatmap tokens={tokens} tall={125} shape="narrow" /></> : waiting}
    </section>
    <section className="panel">
      <div className="panel-head"><div><h2>Top Solana tokens</h2><p>Tokens that started on Solana, by 24 hour volume across every venue. Dollar, staked SOL and wrapped tokens are left out.</p></div><Link className="btn sm" href="/markets">All markets</Link></div>
      {tokens ? <table className="table compact"><thead><tr><th>Token</th><th className="num">Price</th><th className="num">24h</th><th className="num">24h volume</th><th className="num">Market cap</th><th className="num">7 days</th></tr></thead><tbody>
        {tokens.slice(0, 12).map(token => <tr key={token.mint}>
          <td className="lead"><Link className="asset" href={'/token/' + token.mint} prefetch={false}><TokenIcon token={token} /><span><strong>{token.name}</strong><small>{token.symbol}</small></span></Link></td>
          <td data-label="Price" className="num">{usd(token.priceUsd)}</td>
          <td data-label="24h" className={'num ' + tone(token.change24hPct)}>{percent(token.change24hPct)}</td>
          <td data-label="24h volume" className="num">{compactUsd(token.volume24hUsd)}</td>
          <td data-label="Market cap" className="num">{compactUsd(token.marketCapUsd)}</td>
          <td data-label="7 days" className="num"><Sparkline values={token.week} up={token.week[token.week.length - 1] >= token.week[0]} /></td>
        </tr>)}
      </tbody></table> : waiting}
    </section>
  </div>;
}

'use client';
import { useState } from 'react';
import TradeButton from './TradeButton';
import { usePolling } from '@/hooks/usePolling';
import { DEFAULT_NETWORK_COST_USD, venuePoolPrice } from '@/lib/arbitrage';
import { fetchAssetMarkets, type AssetMarkets } from '@/lib/estimates';
import { percent, money, usd } from '@/lib/format';

export default function ArbitragePanel({ mint }: { mint: string }) {
  const [input, setInput] = useState('1000');
  const [size, setSize] = useState(1000);
  const [costInput, setCostInput] = useState(String(DEFAULT_NETWORK_COST_USD));
  const [cost, setCost] = useState(DEFAULT_NETWORK_COST_USD);
  const [data, setData] = useState<AssetMarkets | null>(null);
  const [error, setError] = useState('');

  usePolling(async current => {
    try {
      const next = await fetchAssetMarkets(mint, size, cost);
      if (!current()) return;
      setData(next); setError('');
    }
    catch (cause) {
      if (!current()) return;
      // An estimate that can no longer be refreshed is removed, not left looking current.
      setData(null); setError(cause instanceof Error ? cause.message : 'Market data is unavailable.');
    }
  }, 60_000, mint + size + ':' + cost);

  const estimate = data?.estimate;
  const gap = data?.dexDexSpreads?.[0];
  const route = estimate ? [['Buy', estimate.buyVenue], ['Sell', estimate.sellVenue]].flatMap(([side, venue]) => {
    const pool = venuePoolPrice(data?.dexMarkets || [], venue);
    return pool ? [{ side, venue, pool }] : [];
  }) : [];
  return <section className="panel">
    <div className="panel-head">
      <div><h2>DEX arbitrage estimate</h2><p>Buying on one Solana DEX and selling on another. Refreshes every minute.</p></div>
      {data?.fetchedAt && <span className="tag">{new Date(data.fetchedAt).toLocaleTimeString()}</span>}
    </div>
    <form className="row" onSubmit={event => { event.preventDefault(); const nextSize = Math.min(100000, Math.max(10, Number(input) || 1000));
      const nextCost = costInput.trim() === '' ? DEFAULT_NETWORK_COST_USD : Math.min(100, Math.max(0, Number(costInput) || 0));
      if (nextSize !== size || nextCost !== cost) { setData(null); setSize(nextSize); setCost(nextCost); } }}>
      <label className="row">Trade size (USDC)<input style={{ width: 130 }} type="number" min={10} max={100000} value={input} onChange={event => setInput(event.target.value)} /></label>
      <label className="row">Network fees (USD)<input style={{ width: 90 }} type="number" min={0} max={100} step="any" value={costInput} onChange={event => setCostInput(event.target.value)} /></label>
      <button className="btn">Recalculate</button>
    </form>
    <p className="small muted">Network fees cover both swaps. Raise it if you use a higher priority fee. Pool fees are already in the quotes.</p>
    {error && <p className="error">{error}</p>}
    {!data && !error && <div className="empty">Getting DEX quotes…</div>}
    {data && <>
      {estimate && <div className="route-card">
        <div className="route-flow">
          <div className="route-leg"><span>Buy on</span><strong>{estimate.buyVenue}</strong></div>
          <b className="route-arrow" aria-hidden="true">→</b>
          <div className="route-leg sell"><span>Sell on</span><strong>{estimate.sellVenue}</strong></div>
        </div>
        <div className="route-result">
          <strong className={estimate.estimatedNetProfitUsd > 0 ? 'up' : 'down'}>{money(estimate.estimatedNetProfitUsd) + ' net'}</strong>
          <span className="small muted">Before network fees {money(estimate.grossProfitUsd)} ({percent(estimate.grossProfitPct, 3)}) on {usd(estimate.tradeSizeUsd)}</span>
        </div>
      </div>}
      {estimate && <TradeButton mint={mint} estimate={estimate} />}
      {estimate?.priceImpactPct != null && <p className="small muted">Price impact across both swaps: {percent(estimate.priceImpactPct, 3)}</p>}
      {!!data.venuesQuoted?.length && <p className="small muted">DEXs quoted: {data.venuesQuoted.join(', ')}</p>}
      {(route.length > 0 || gap) && <div className="small muted">
        <p>CoinGecko pool prices (spot, before fees and price impact):</p>
        {route.map(({ side, venue, pool }) => <p key={side}>{side} side, <a href={pool.poolUrl} target="_blank" rel="noreferrer">{venue} {pool.pair} ↗</a>: {usd(pool.priceUsd)}</p>)}
        {gap && <p>Widest pool gap: {percent(gap.grossSpreadPct, 3)}, {gap.buyVenue} → {gap.sellVenue}</p>}
      </div>}
      {data.warnings?.map(warning => <p className="small warn" key={warning}>{warning}</p>)}
    </>}
    <p className="note">A snapshot, not a guaranteed fill. The two swaps are quoted separately, so the price can move before you trade. It leaves out failed transactions, MEV, token account rent and tax.</p>
  </section>;
}

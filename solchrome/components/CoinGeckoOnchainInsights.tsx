'use client';

import { useEffect, useMemo, useState } from 'react';

type Json = Record<string, any>;
type Pool = { id: string; address: string; name: string; dex: string; liquidity: number; volume: number; price: number; change: number; base: string; quote: string };
const usd = (n: number) => Number.isFinite(n) ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 6 : 2 }).format(n) : '—';
const compact = (n: number) => Number.isFinite(n) ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n) : '—';

function parsePools(payload: Json): Pool[] {
  const included = new Map<string, Json>((payload.included || []).map((item: Json) => [String(item.id), item]));
  return (payload.data || []).map((item: Json) => {
    const a = item.attributes || {};
    const r = item.relationships || {};
    const base = included.get(String(r.base_token?.data?.id || ''))?.attributes || {};
    const quote = included.get(String(r.quote_token?.data?.id || ''))?.attributes || {};
    const dex = included.get(String(r.dex?.data?.id || ''))?.attributes || {};
    return {
      id: String(item.id || ''),
      address: String(a.address || String(item.id || '').split('_').slice(1).join('_')),
      name: String(a.name || ((base.symbol || '?') + ' / ' + (quote.symbol || '?'))),
      dex: String(dex.name || r.dex?.data?.id || 'Solana DEX'),
      liquidity: Number(a.reserve_in_usd || 0),
      volume: Number(a.volume_usd?.h24 || 0),
      price: Number(a.base_token_price_usd || 0),
      change: Number(a.price_change_percentage?.h24 || 0),
      base: String(base.symbol || ''),
      quote: String(quote.symbol || ''),
    } as Pool;
  }).filter((p: Pool) => p.address && Number.isFinite(p.liquidity));
}

export default function CoinGeckoOnchainInsights() {
  const [pools, setPools] = useState<Pool[]>([]);
  const [selected, setSelected] = useState('');
  const [trades, setTrades] = useState<Json[]>([]);
  const [candles, setCandles] = useState<number[][]>([]);
  const [status, setStatus] = useState('Loading CoinGecko Solana pools…');
  const [updatedAt, setUpdatedAt] = useState('');
  const activePool = useMemo(() => pools.find(p => p.address === selected) || null, [pools, selected]);

  useEffect(() => {
    let alive = true;
    fetch('/api/coingecko/onchain?view=pools&page=1', { cache: 'no-store' })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Pool discovery failed'); return data; })
      .then(data => {
        if (!alive) return;
        const next = parsePools(data);
        setPools(next);
        setSelected(current => current || next[0]?.address || '');
        setUpdatedAt(data.fetchedAt || new Date().toISOString());
        setStatus(next.length ? 'CoinGecko Onchain pool discovery connected.' : 'No Solana pools returned by CoinGecko.');
      })
      .catch(error => { if (alive) setStatus(error instanceof Error ? error.message : 'CoinGecko pool discovery unavailable.'); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    const load = async () => {
      try {
        const [tradeResponse, ohlcvResponse] = await Promise.all([
          fetch('/api/coingecko/onchain?view=trades&pool=' + encodeURIComponent(selected), { cache: 'no-store' }),
          fetch('/api/coingecko/onchain?view=ohlcv&pool=' + encodeURIComponent(selected) + '&timeframe=minute&aggregate=1&limit=60', { cache: 'no-store' }),
        ]);
        const [tradeData, ohlcvData] = await Promise.all([tradeResponse.json(), ohlcvResponse.json()]);
        if (!tradeResponse.ok) throw new Error(tradeData.error || 'Pool trades unavailable');
        if (!ohlcvResponse.ok) throw new Error(ohlcvData.error || 'Pool OHLCV unavailable');
        if (!alive) return;
        setTrades((tradeData.data || []).slice(0, 8));
        setCandles(ohlcvData.data?.attributes?.ohlcv_list || []);
        setUpdatedAt(new Date().toISOString());
        setStatus('CoinGecko Onchain trades and pool OHLCV connected.');
      } catch (error) {
        if (alive) setStatus(error instanceof Error ? error.message : 'Onchain pool detail unavailable.');
      }
    };
    load();
    const timer = setInterval(load, 10000);
    return () => { alive = false; clearInterval(timer); };
  }, [selected]);

  return <section className="panel mt-5">
    <div className="panel-head"><div><div className="eyebrow">COINGECKO · GECKOTERMINAL</div><h2>Solana Onchain intelligence</h2><p>Top liquidity pools, recent swaps and pool-level OHLCV from CoinGecko.</p></div><span className="chart-source">ONCHAIN DATA</span></div>
    <p className="fine-print" aria-live="polite">{status}{updatedAt ? ' · Updated ' + new Date(updatedAt).toLocaleTimeString() : ''}</p>
    {pools.length > 0 && <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs"><thead><tr><th className="p-2">Pool / DEX</th><th className="p-2 text-right">Liquidity</th><th className="p-2 text-right">24h volume</th><th className="p-2 text-right">24h</th></tr></thead><tbody>{pools.slice(0, 10).map(pool => <tr key={pool.address} className={selected === pool.address ? 'bg-[#17251d]' : ''}><td className="p-2"><button type="button" className="text-left hover:text-[#a8f36a]" onClick={() => setSelected(pool.address)}><strong>{pool.name}</strong><small className="block text-[#829098]">{pool.dex}</small></button></td><td className="p-2 text-right">{usd(pool.liquidity)}</td><td className="p-2 text-right">{usd(pool.volume)}</td><td className="p-2 text-right">{pool.change.toFixed(2)}%</td></tr>)}</tbody></table></div>
      <div className="grid gap-4">
        <div><h3 className="mb-2 text-sm font-semibold">Selected pool: {activePool?.name || selected.slice(0, 8)}</h3><p className="text-xs text-[#829098]">{activePool?.dex} · {activePool?.base}/{activePool?.quote}</p><div className="mt-2 flex flex-wrap gap-2"><a className="text-xs text-[#a8f36a]" href={'https://www.geckoterminal.com/solana/pools/' + encodeURIComponent(selected)} target="_blank" rel="noreferrer">Open on GeckoTerminal ↗</a><button type="button" className="text-xs text-[#a8f36a]" onClick={() => navigator.clipboard.writeText(selected)}>Copy pool address</button></div></div>
        <div><h4 className="mb-2 text-xs font-semibold uppercase tracking-wide">Recent pool trades</h4>{trades.length ? <ul className="space-y-2">{trades.slice(0, 6).map((trade, i) => { const a = trade.attributes || {}; return <li key={String(a.tx_hash || i)} className="flex justify-between gap-2 text-xs"><span className={String(a.kind || '').toLowerCase() === 'buy' ? 'text-[#a8f36a]' : 'text-[#ff9b9b]'}>{String(a.kind || 'Swap').toUpperCase()}</span><span>{usd(Number(a.volume_in_usd || 0))}</span><span className="text-[#829098]">{a.block_timestamp ? new Date(a.block_timestamp).toLocaleTimeString() : '—'}</span></li>; })}</ul> : <p className="text-xs text-[#829098]">No recent trades returned for this pool.</p>}</div>
        <div><h4 className="mb-2 text-xs font-semibold uppercase tracking-wide">1-minute OHLCV · latest candles</h4>{candles.length ? <div className="grid grid-cols-3 gap-2 text-xs">{candles.slice(-6).reverse().map((candle, i) => <div key={String(candle[0]) + i} className="rounded border border-[#263038] p-2"><span className="block text-[#829098]">{new Date(Number(candle[0]) * 1000).toLocaleTimeString()}</span><strong>{usd(Number(candle[4]))}</strong><span className="block text-[#829098]">Vol {compact(Number(candle[5]))}</span></div>)}</div> : <p className="text-xs text-[#829098]">No OHLCV candles returned yet.</p>}</div>
      </div>
    </div>}
    <p className="mt-3 text-[10px] text-[#829098]">Pool and trade snapshots are provider-cached. They are market intelligence, not executable quotes or guaranteed fills.</p>
  </section>;
}

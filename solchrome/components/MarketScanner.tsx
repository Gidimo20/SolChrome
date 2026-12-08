'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_MINT = 'So11111111111111111111111111111111111111112';
type Market = { dex: string; pairAddress: string; url: string; priceUsd: number; liquidityUsd: number; volume24hUsd: number; baseSymbol: string; quoteSymbol: string; pairCreatedAt: number | null };
type Spread = { buyVenue: string; sellVenue: string; buyPriceUsd: number; sellPriceUsd: number; grossSpreadUsdPerToken: number; grossSpreadPct: number; buyLiquidityUsd: number; sellLiquidityUsd: number; buyPairUrl: string; sellPairUrl: string; classification: string };
type Result = { mint: string; source: string; fetchedAt: string; markets: Market[]; spread: Spread | null; methodology: string; error?: string };

const usd = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: value < 0.01 ? 8 : value < 1 ? 5 : 3 });
const compact = (value: number) => value >= 1_000_000 ? `$${(value / 1_000_000).toFixed(2)}m` : value >= 1_000 ? `$${(value / 1_000).toFixed(1)}k` : `$${value.toFixed(0)}`;

export default function MarketScanner({ selectedMint = '' }: { selectedMint?: string }) {
  const [mint, setMint] = useState(DEFAULT_MINT);
  const activeMint = useRef(DEFAULT_MINT);
  const isScanning = useRef(false);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const scan = useCallback(async (value = mint) => {
    activeMint.current = value.trim();
    if (isScanning.current) return;
    isScanning.current = true;
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/markets?mint=${encodeURIComponent(value.trim())}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load DEX markets.');
      setResult(data);
    } catch (e) { setError(e instanceof Error ? e.message : 'DEX market request failed.'); }
    finally { isScanning.current = false; setLoading(false); }
  }, [mint]);

  useEffect(() => {
    scan(DEFAULT_MINT);
    const timer = setInterval(() => scan(activeMint.current), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedMint) return;
    setMint(selectedMint);
    scan(selectedMint);
  }, [selectedMint]);

  return <section id="markets" className="panel market-panel">
    <div className="panel-head"><div><div className="eyebrow">G · EXCHANGE COMPARISON</div><h2>DEX market watch</h2><p>Compare the highest-liquidity pool found for each Solana venue.</p></div><span className="live-indicator"><i/> {loading ? 'UPDATING' : '1S REFRESH'}</span></div>
    <form className="market-search" onSubmit={e => { e.preventDefault(); scan(); }}>
      <input aria-label="Solana token mint address" value={mint} onChange={e => setMint(e.target.value)} spellCheck={false} placeholder="Paste any Solana token mint address"/>
      <button type="submit" disabled={loading}>{loading ? 'Scanning…' : 'Scan DEXs'}</button>
    </form>
    {error && <p className="error-text">{error}</p>}
    {result?.spread ? <div className="spread-summary">
      <div><span className="spread-kicker">LARGEST INDICATIVE SPOT SPREAD</span><strong>{result.spread.grossSpreadPct.toFixed(3)}%</strong><small>{usd(result.spread.grossSpreadUsdPerToken)} per token before costs</small></div>
      <div className="spread-route"><span>BUY ON <b>{result.spread.buyVenue}</b></span><span className="route-arrow">→</span><span>SELL ON <b>{result.spread.sellVenue}</b></span><small>Buy {usd(result.spread.buyPriceUsd)} · Sell {usd(result.spread.sellPriceUsd)}</small></div>
      <div className="spread-links"><a href={result.spread.buyPairUrl} target="_blank" rel="noreferrer">Buy pool ↗</a><a href={result.spread.sellPairUrl} target="_blank" rel="noreferrer">Sell pool ↗</a></div>
    </div> : <div className="spread-empty">{result ? 'No qualifying cross-venue spread found. At least two venues with sufficient liquidity and volume are required.' : 'Loading pool prices…'}</div>}
    <div className="market-table"><div className="table-row table-head"><span>VENUE / PAIR</span><span>PRICE USD</span><span>LIQUIDITY</span><span>24H VOLUME</span></div>
      {result?.markets?.length ? result.markets.slice(0,8).map(m => <div className="table-row" key={m.pairAddress}><span className="asset-cell"><b className="coin sol-coin">◎</b><span><strong>{m.dex}</strong><small>{m.baseSymbol}/{m.quoteSymbol} · {m.pairAddress.slice(0,5)}…</small></span></span><strong>{usd(m.priceUsd)}</strong><span className="venue-cell">{compact(m.liquidityUsd)}</span><span className="venue-cell">{compact(m.volume24hUsd)}</span></div>) : <div className="spread-empty">{result ? 'No Solana pools found for this mint.' : 'Market rows will appear when the first scan completes.'}</div>}
    </div>
    <div className="notice-line"><span>ⓘ</span>{result?.methodology || 'Comparisons are based on indexed pool prices.'} Jupiter is an aggregator, not a standalone liquidity pool, so its execution quote is shown in the swap module.</div>
    {result?.fetchedAt && <div className="market-updated">Source: {result.source} · Updated {new Date(result.fetchedAt).toLocaleTimeString()}</div>}
  </section>;
}

'use client';
import { useState } from 'react';
import BinanceNetworkCheck from './BinanceNetworkCheck';
import { usePolling } from '@/hooks/usePolling';
import { estimates, fetchAssetMarkets, type AssetMarkets } from '@/lib/estimates';
import { compactUsd, percent, money, usd } from '@/lib/format';

export default function ArbitragePanel({ coinId, mint, symbol, onLivePair }: { coinId: string; mint: string; symbol: string; onLivePair?: (pair: string | null) => void }) {
  const [input, setInput] = useState('1000');
  const [size, setSize] = useState(1000);
  const [feeInput, setFeeInput] = useState('10');
  const [fee, setFee] = useState(10);
  const [data, setData] = useState<AssetMarkets | null>(null);
  const [error, setError] = useState('');

  usePolling(async current => {
    try {
      const next = await fetchAssetMarkets(coinId, mint, size, undefined, fee);
      if (!current()) return;
      setData(next); setError('');
      // Listings are matched by CoinGecko ID, so this pair is this exact token.
      const listed = next.markets?.find(venue => venue.exchangeId === 'binance' && venue.targetAsset === 'USDT');
      onLivePair?.(listed ? listed.baseAsset + listed.targetAsset : null);
    }
    catch (cause) {
      if (!current()) return;
      // An estimate that can no longer be refreshed is removed, not left looking current.
      setData(null); setError(cause instanceof Error ? cause.message : 'Market data is unavailable.');
    }
  }, 60_000, coinId + mint + size + ':' + fee);

  const results = data ? estimates(data) : [];
  const binanceRow = data?.binanceNetworkCheck ? data.markets?.findIndex(venue => venue.exchangeId === 'binance') : -1;
  return <section className="panel">
    <div className="panel-head">
      <div><h2>Arbitrage estimate</h2><p>Buying on one venue and selling on another. Refreshes every minute.</p></div>
      {data?.fetchedAt && <span className="tag">{new Date(data.fetchedAt).toLocaleTimeString()}</span>}
    </div>
    <form className="row" onSubmit={event => { event.preventDefault(); const nextSize = Math.min(100000, Math.max(10, Number(input) || 1000));
      const nextFee = feeInput.trim() === '' ? 10 : Math.min(1000, Math.max(0, Number(feeInput) || 0));
      if (nextSize !== size || nextFee !== fee) { setData(null); setSize(nextSize); setFee(nextFee); } }}>
      <label className="row">Trade size (USD)<input style={{ width: 130 }} type="number" min={10} max={100000} value={input} onChange={event => setInput(event.target.value)} /></label>
      <label className="row">Fee per side (bps)<input style={{ width: 90 }} type="number" min={0} max={1000} value={feeInput} onChange={event => setFeeInput(event.target.value)} /></label>
      <button className="btn">Recalculate</button>
    </form>
    <p className="small muted">10 bps is 0.10%. Use your own exchange fee tier for a closer figure.</p>
    {error && <p className="error">{error}</p>}
    {!data && !error && <div className="empty">Reading order books…</div>}
    {data && <>
      <div className="stats" style={{ marginTop: 14 }}>
        {results.map(item => <div className="stat" key={item.source}>
          <span className="muted small">{item.source}</span>
          <strong className={(item.net ?? item.gross) > 0 ? 'up' : 'down'}>{item.net === null ? money(item.gross) + ' gross' : money(item.net) + ' net'}</strong>
          <div className="small">Buy on {item.buy}<br />Sell on {item.sell}</div>
          <div className="small muted">Before fees {money(item.gross)} ({percent(item.pct, 3)}) on {usd(item.size)}</div>
        </div>)}
      </div>
      {data.dexCexEstimate?.jupiterPriceImpactPct != null && <p className="small muted">Jupiter price impact: {percent(data.dexCexEstimate.jupiterPriceImpactPct, 3)}</p>}
      {data.warnings?.map(warning => <p className="small warn" key={warning}>{warning}</p>)}
      {!!data.markets?.length && <>
        <h3 style={{ marginTop: 20 }}>Exchange prices</h3>
        <table className="table"><thead><tr><th>Exchange</th><th>Pair</th><th className="num">Price</th><th className="num">24h volume</th><th /></tr></thead><tbody>
          {data.markets.slice(0, 20).map((venue, index) => <tr key={venue.exchangeId + venue.pair + index}>
            <td className="lead"><strong>{venue.exchange}</strong></td>
            <td data-label="Pair">{venue.pair}</td>
            <td data-label="Price" className="num">{usd(venue.priceUsd)}</td>
            <td data-label="24h volume" className="num">{compactUsd(venue.volume24hUsd)}</td>
            <td className="num">{venue.tradeUrl && <a href={venue.tradeUrl} target="_blank" rel="noreferrer">Open ↗</a>}
              {index === binanceRow && <BinanceNetworkCheck coin={venue.baseAsset.toUpperCase() || symbol} mint={mint} />}</td>
          </tr>)}
        </tbody></table>
      </>}
    </>}
    <p className="note">A snapshot, not a guaranteed fill. It leaves out transfer and withdrawal costs, deposit availability, network fees, delay and tax. Check the exchange supports this exact token on Solana before moving funds.</p>
  </section>;
}

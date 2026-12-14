'use client';
import { useState } from 'react';
import { usePolling } from '@/hooks/usePolling';
import { compactUsd, percent, usd } from '@/lib/format';

type Market = { dex: string; pairAddress: string; url: string; priceUsd: number; liquidityUsd: number; volume24hUsd: number; baseSymbol: string; quoteSymbol: string };
type Result = { source?: string; markets: Market[]; spread: { buyVenue: string; sellVenue: string; grossSpreadPct: number } | null };

export default function DexPools({ mint }: { mint: string }) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  usePolling(async () => {
    try {
      const response = await fetch('/api/markets?mint=' + mint);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setResult(data); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Pool data unavailable.'); }
  }, 15_000, mint);

  return <section className="panel">
    <div className="panel-head"><div><h2>DEX pools</h2><p>The deepest pool on each DEX{result?.source ? ', from ' + result.source : ''}.</p></div>
      {result?.spread && <span className="tag">Gap {percent(result.spread.grossSpreadPct, 3)}: {result.spread.buyVenue} → {result.spread.sellVenue}</span>}</div>
    {error && <p className="error">{error}</p>}
    {!result?.markets.length ? <div className="empty">{result ? 'No Solana pools found.' : error ? 'Pools could not be loaded.' : 'Loading pools…'}</div> :
      <table className="table"><thead><tr><th>DEX</th><th className="num">Price</th><th className="num">Liquidity</th><th className="num">24h volume</th></tr></thead><tbody>
        {result.markets.slice(0, 8).map(market => <tr key={market.pairAddress}>
          <td className="lead"><a href={market.url} target="_blank" rel="noreferrer">{market.dex} ↗</a> <span className="small muted">{market.baseSymbol}/{market.quoteSymbol}</span></td>
          <td data-label="Price" className="num">{usd(market.priceUsd)}</td>
          <td data-label="Liquidity" className="num">{compactUsd(market.liquidityUsd)}</td>
          <td data-label="24h volume" className="num">{compactUsd(market.volume24hUsd)}</td>
        </tr>)}
      </tbody></table>}
    <p className="note">A gap between pools is not profit: fees, slippage and price impact come first.</p>
  </section>;
}

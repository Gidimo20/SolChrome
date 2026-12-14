'use client';
import Link from 'next/link';
import { useState } from 'react';
import { usePolling } from '@/hooks/usePolling';
import { fetchAssetMarkets, type DexSpread, type Estimate } from '@/lib/estimates';
import { compactUsd, percent, shortAddress, money } from '@/lib/format';

type Candidate = { mint: string; name: string; symbol: string; liquidityUsd: number; volume24hUsd: number };
const SCAN_LIMIT = 5;
type Row = { asset: Candidate; estimate: Estimate | null; spread: DexSpread | null; note: string };

export default function Radar() {
  const [filters, setFilters] = useState({ liquidity: 25000, volume: 10000, size: 1000 });
  const [applied, setApplied] = useState({ ...filters, version: 0 });
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState('');

  usePolling(async current => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ minLiquidityUsd: String(applied.liquidity), minVolume24hUsd: String(applied.volume) });
      const response = await fetch('/api/opportunity-discovery?' + params);
      const discovery = await response.json();
      if (!response.ok) throw new Error(discovery.error || 'Discovery failed.');
      // Each token takes up to nine Jupiter quotes, so only the first few are scanned, one at a time.
      const found: Candidate[] = (discovery.assets || []).slice(0, SCAN_LIMIT);
      const next: Row[] = [];
      for (const asset of found) {
        if (!current()) return;
        let row: Row;
        let limited = false;
        try {
          const data = await fetchAssetMarkets(asset.mint, applied.size);
          limited = Boolean(data.rateLimited);
          row = { asset, estimate: data.estimate || null, spread: data.dexDexSpreads?.[0] || null, note: data.warnings?.[0] || '' };
        } catch (cause) {
          row = { asset, estimate: null, spread: null, note: cause instanceof Error ? cause.message : 'Scan failed.' };
        }
        if (!current()) return;
        next.push(row);
        setRows([...next]);
        // Asking again straight away would only be refused.
        if (limited) break;
      }
      if (!current()) return;
      setRows(next);
      setUpdated(new Date().toLocaleTimeString());
    } catch (cause) {
      if (!current()) return;
      setRows([]);
      setError(cause instanceof Error ? cause.message : 'Scan failed.');
    }
    setLoading(false);
  }, 300_000, JSON.stringify(applied));

  const score = (row: Row) => row.estimate ? row.estimate.estimatedNetProfitUsd : -Infinity;
  const ranked = [...rows].sort((a, b) => score(b) - score(a) || (b.spread?.grossSpreadPct || 0) - (a.spread?.grossSpreadPct || 0));
  const field = (label: string, key: keyof typeof filters) =>
    <label>{label}<input type="number" min={0} value={filters[key]} onChange={event => setFilters({ ...filters, [key]: Number(event.target.value) })} /></label>;

  return <section className="panel">
    <div className="panel-head">
      <div><h2>Market radar</h2><p>Up to five busy Solana tokens, ranked by estimated DEX-to-DEX result.</p></div>
      <span className="tag">{loading ? 'Scanning…' : updated ? 'Updated ' + updated : 'Idle'}</span>
    </div>
    <form onSubmit={event => { event.preventDefault(); setApplied({ ...filters, version: applied.version + 1 }); }}>
      <div className="fields">{field('Minimum pool liquidity (USD)', 'liquidity')}{field('Minimum 24h volume (USD)', 'volume')}{field('Trade size (USD)', 'size')}</div>
      <button className="btn primary" disabled={loading}>Scan now</button>
    </form>
    {error && <p className="error">{error}</p>}
    {!ranked.length ? <div className="empty">{loading ? 'Looking for tokens…' : 'No tokens passed these filters.'}</div> :
      <table className="table"><thead><tr><th>Token</th><th className="num">24h volume</th><th>Best DEX route</th><th className="num">Result</th><th className="num">Pool gap</th></tr></thead><tbody>
        {ranked.map(({ asset, estimate, spread, note }) => <tr key={asset.mint}>
          <td className="lead"><Link className="asset" href={'/token/' + asset.mint}><span className="avatar">{asset.symbol.slice(0, 2)}</span><span><strong>{asset.symbol}</strong><small>{asset.name} · {shortAddress(asset.mint)}</small></span></Link></td>
          <td data-label="24h volume" className="num">{compactUsd(asset.volume24hUsd)}</td>
          <td data-label="Route" className="small">{estimate ? <>{estimate.buyVenue} → {estimate.sellVenue}</> : <span className="muted">{note || 'No estimate'}</span>}</td>
          <td data-label="Result" className={'num ' + (estimate ? (estimate.estimatedNetProfitUsd > 0 ? 'up' : 'down') : '')}>{estimate ? money(estimate.estimatedNetProfitUsd) + ' net' : '—'}</td>
          <td data-label="Pool gap" className="num">{spread ? percent(spread.grossSpreadPct) : '—'}</td>
        </tr>)}
      </tbody></table>}
    <p className="note">“Result” quotes a real buy on one DEX and a real sell on another. “Pool gap” is only the price difference between two pools, before any costs, and gaps above 5% are ignored as bad data.</p>
  </section>;
}

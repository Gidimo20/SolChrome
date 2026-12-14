'use client';
import Link from 'next/link';
import { useState } from 'react';
import { usePolling } from '@/hooks/usePolling';
import { compactUsd, usd } from '@/lib/format';
import type { WhaleActivity } from '@/lib/whales';

type Alert = WhaleActivity & { label: string; walletTags: string[] };
type Data = { alerts: Alert[]; thresholdUsd: number; message?: string; coverage?: string };

export default function WhaleList({ mint }: { mint?: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [side, setSide] = useState('all');
  const [minimum, setMinimum] = useState(0);
  const [token, setToken] = useState('');
  const [twoWay, setTwoWay] = useState(false);

  usePolling(async () => {
    try {
      const response = await fetch('/api/whales', { cache: 'no-store' });
      const next = await response.json();
      if (!response.ok) throw new Error(next.error || 'Whale feed unavailable.');
      setData(next); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Whale feed unavailable.'); }
  }, 60_000);

  const alerts = (data?.alerts || []).filter(alert => (!mint || alert.tokenAddress === mint)
    && (twoWay || !alert.twoWay)
    && (side === 'all' || alert.direction === side) && alert.totalUsd >= minimum
    && (!token || (alert.tokenSymbol + ' ' + alert.tokenName).toLowerCase().includes(token.toLowerCase())));

  return <section className="panel">
    <div className="panel-head"><div><h2>{mint ? 'Large trades' : 'Large buys and sells'}</h2><p>Trades of {usd(data?.thresholdUsd || 100000)} or more, grouped by wallet. Stablecoin swaps are left out.</p></div></div>
    {!mint && <div className="fields">
      <label>Side<select value={side} onChange={event => setSide(event.target.value)}><option value="all">Buys and sells</option><option value="BUY">Buys</option><option value="SELL">Sells</option></select></label>
      <label>Total at least<select value={minimum} onChange={event => setMinimum(Number(event.target.value))}><option value={0}>Any</option><option value={250000}>$250k</option><option value={1000000}>$1M</option></select></label>
      <label>Token<input value={token} onChange={event => setToken(event.target.value)} placeholder="e.g. SOL" /></label>
    </div>}
    <label className="row small muted"><input type="checkbox" style={{ width: 'auto', minHeight: 0 }} checked={twoWay} onChange={event => setTwoWay(event.target.checked)} />
      Show wallets trading both ways (often bots){data && !twoWay ? ' · ' + data.alerts.filter(alert => alert.twoWay && (!mint || alert.tokenAddress === mint)).length + ' hidden' : ''}</label>
    {error && <p className="error">{error}</p>}
    {data?.message && <p className="small warn">{data.message}</p>}
    {!alerts.length ? <div className="empty">{data ? 'No matching large trades in the monitored pools right now.' : error ? 'The feed could not be loaded.' : 'Loading trades…'}</div> :
      <table className="table"><thead><tr><th>Wallet</th><th>Trade</th><th className="num">Total</th><th>Latest</th></tr></thead><tbody>
        {alerts.map(alert => <tr key={alert.wallet + alert.tokenAddress + alert.direction}>
          <td className="lead"><Link href={'/wallet/' + alert.wallet} prefetch={false}>{alert.label}</Link>{alert.walletTags.map(tag => <span className="tag" key={tag}> {tag}</span>)}</td>
          <td data-label="Trade"><span><b className={alert.direction === 'BUY' ? 'up' : 'down'}>{alert.direction === 'BUY' ? 'Bought' : 'Sold'}</b> <Link href={'/token/' + alert.tokenAddress} prefetch={false}>{alert.tokenSymbol}</Link>{alert.tradeCount > 1 ? ' · ' + alert.tradeCount + ' trades' : ''}{alert.twoWay && <span className="tag warn" title="This wallet also traded a similar amount the other way"> two-way</span>}</span></td>
          <td data-label="Total" className="num">{compactUsd(alert.totalUsd)}</td>
          <td data-label="Latest" className="small"><a href={'https://solscan.io/tx/' + alert.signature} target="_blank" rel="noreferrer">{alert.timestamp ? new Date(alert.timestamp).toLocaleString() : 'Recent'} ↗</a></td>
        </tr>)}
      </tbody></table>}
    {data?.coverage && <p className="note">{data.coverage} Tags describe a wallet’s size and recent trades in these pools. Neither tags nor names prove who owns it.</p>}
  </section>;
}

'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { shortAddress } from '@/lib/format';
import type { Activity } from '@/lib/wallet';

type Page = { activity: Activity[]; symbols: Record<string, string>; next: string | null };
const amount = (value: number) => (value > 0 ? '+' : '') + new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6 }).format(value);

export default function WalletView({ address }: { address: string }) {
  const [activity, setActivity] = useState<Activity[]>([]);
  const [symbols, setSymbols] = useState<Record<string, string>>({});
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (before: string) => {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/wallet?' + new URLSearchParams(before ? { address, before } : { address }));
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'History unavailable.');
      const page = data as Page;
      setActivity(current => before ? [...current, ...page.activity] : page.activity);
      setSymbols(current => ({ ...current, ...page.symbols }));
      setNext(page.next);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'History unavailable.'); }
    setLoading(false);
  }, [address]);

  useEffect(() => { load(''); }, [load]);

  return <section className="panel">
    <div className="panel-head">
      <div><h2 className="mono">{shortAddress(address)}</h2><p>Recent transactions, showing what this wallet gained and lost.</p></div>
      <a className="btn sm" href={'https://solscan.io/account/' + address} target="_blank" rel="noreferrer">Solscan ↗</a>
    </div>
    {error && <p className="error">{error} <button type="button" className="btn sm" onClick={() => load('')}>Try again</button></p>}
    {!activity.length ? <div className="empty">{loading ? 'Loading history…' : error ? 'Nothing to show.' : 'No transactions found.'}</div> :
      <table className="table"><thead><tr><th>When</th><th>Action</th><th>Change</th><th /></tr></thead><tbody>
        {activity.map(item => <tr key={item.signature}>
          <td className="lead small">{item.timestamp ? new Date(item.timestamp).toLocaleString() : 'Unknown time'}</td>
          <td data-label="Action">{item.type}{item.source ? ' · ' + item.source : ''}{item.failed && <span className="tag warn"> failed</span>}</td>
          <td data-label="Change"><span>{item.changes.length ? item.changes.map(change => <span key={change.mint} style={{ display: 'block' }} className={change.amount > 0 ? 'up' : 'down'}>
            {amount(change.amount)} <Link href={'/token/' + change.mint} prefetch={false}>{symbols[change.mint] || shortAddress(change.mint)}</Link></span>) : <span className="muted">No balance change</span>}</span></td>
          <td className="num"><a href={'https://solscan.io/tx/' + item.signature} target="_blank" rel="noreferrer">Details ↗</a></td>
        </tr>)}
      </tbody></table>}
    {next && <button type="button" className="btn" style={{ marginTop: 12 }} disabled={loading} onClick={() => load(next)}>{loading ? 'Loading…' : 'Older transactions'}</button>}
    <p className="note">A wallet address does not say who owns it. SOL movements under 0.003 are left out as fees and rent.</p>
  </section>;
}

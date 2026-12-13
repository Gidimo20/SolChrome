'use client';
import Link from 'next/link';
import { useState } from 'react';
import { TokenIcon } from './Overview';
import { useWallet } from './Wallet';
import { WatchButton } from './Watchlist';
import { usePolling } from '@/hooks/usePolling';
import { shortAddress, usd } from '@/lib/format';
import type { Holding } from '@/lib/holdings';

type Data = { holdings: Holding[]; count: number; totalUsd: number | null; leftOut: number };
const quantity = (value: number) => new Intl.NumberFormat('en-US', value >= 1e6 ? { notation: 'compact', maximumFractionDigits: 2 } : { maximumSignificantDigits: 6 }).format(value);

export default function Holdings({ address }: { address: string }) {
  const { connected } = useWallet();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);

  usePolling(async current => {
    try {
      const response = await fetch('/api/holdings?address=' + address, { cache: 'no-store' });
      const next = await response.json();
      if (!response.ok) throw new Error(next.error);
      if (current()) { setData(next); setError(''); }
    } catch (cause) { if (current()) { setData(null); setError(cause instanceof Error ? cause.message : 'Balances are unavailable right now.'); } }
  }, 120_000, address);

  return <section className="panel">
    <div className="panel-head"><div><h2>Holdings</h2><p>Balances read from the chain. Values are estimates.</p></div>{connected?.address === address && <span className="tag good">Your wallet</span>}</div>
    {!data ? <div className="empty">{error || 'Reading balances…'}</div> : <>
      <div className="price-big">{usd(data.totalUsd)}</div>
      {data.leftOut > 0 && <p className="small muted">{data.leftOut} of {data.count} tokens left out of this total, because we found no price, or the pool is too small to trust.</p>}
      {!data.holdings.length ? <div className="empty">This wallet holds no tokens.</div> :
        <table className="table"><thead><tr><th>Token</th><th className="num">Amount</th><th className="num">Value</th><th /></tr></thead><tbody>
          {data.holdings.slice(0, all ? undefined : 10).map(item => <tr key={item.mint}>
            <td className="lead"><Link className="asset" href={'/token/' + item.mint} prefetch={false}><TokenIcon token={item} /><span><strong>{item.symbol || item.name}</strong><small>{item.symbol ? item.name + ' · ' : ''}{shortAddress(item.mint)}</small></span></Link></td>
            <td data-label="Amount" className="num">{quantity(item.amount)}</td>
            <td data-label="Value" className="num">{item.thin ? <span className="tag warn" title="The pool behind this price is too small to trust">price not trusted</span> : item.valueUsd === null ? <span className="muted">No price</span> : usd(item.valueUsd)}</td>
            <td className="num">{item.coinId && !item.thin && <WatchButton asset={{ mint: item.mint, name: item.name, symbol: item.symbol, coinId: item.coinId }} />}</td>
          </tr>)}
        </tbody></table>}
      {!all && data.holdings.length > 10 && <button type="button" className="btn" style={{ marginTop: 12 }} onClick={() => setAll(true)}>Show {data.holdings.length - 10} more</button>}
      {data.count > data.holdings.length && all && <p className="small muted">Showing the first {data.holdings.length} of {data.count}.</p>}
    </>}
    <p className="note">Wallets often receive unwanted tokens. NFTs, staked SOL and funds inside other apps are not shown.</p>
  </section>;
}

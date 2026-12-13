'use client';
import Link from 'next/link';
import { useState } from 'react';
import { usePolling } from '@/hooks/usePolling';
import { compactUsd, percent, shortAddress, usd } from '@/lib/format';

type Coin = { mint: string; name: string; symbol: string; image?: string | null; priceUsd: number | null; change24hPct: number | null; liquidityUsd: number; volume24hUsd: number };

export default function Trending() {
  const [coins, setCoins] = useState<Coin[] | null>(null);
  const [error, setError] = useState('');
  usePolling(async () => {
    try {
      const response = await fetch('/api/trending');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setCoins(data.coins || []); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Trending feed unavailable.'); }
  }, 300_000);

  return <section className="panel">
    <div className="panel-head"><div><h2>Trending on Solana</h2><p>Figures are for each token’s largest trending pool, with at least $100k liquidity.</p></div></div>
    {error && <p className="error">{error}</p>}
    {!coins?.length ? <div className="empty">{coins ? 'Nothing is trending above the liquidity floor.' : error ? 'The feed could not be loaded.' : 'Loading…'}</div> :
      <table className="table compact"><thead><tr><th>Token</th><th className="num">Price</th><th className="num">24h</th><th className="num">Liquidity</th><th className="num">24h volume</th></tr></thead><tbody>
        {coins.slice(0, 12).map(coin => <tr key={coin.mint}>
          <td className="lead"><Link className="asset" href={'/token/' + coin.mint}>{coin.image ? <img src={coin.image} alt="" /> : <span className="avatar">{coin.symbol.slice(0, 2)}</span>}<span><strong>{coin.name}</strong><small>{coin.symbol} · {shortAddress(coin.mint)}</small></span></Link></td>
          <td data-label="Price" className="num">{usd(coin.priceUsd)}</td>
          <td data-label="24h" className={'num ' + (coin.change24hPct == null ? '' : coin.change24hPct >= 0 ? 'up' : 'down')}>{percent(coin.change24hPct)}</td>
          <td data-label="Liquidity" className="num">{compactUsd(coin.liquidityUsd)}{coin.liquidityUsd < 1_000_000 && <span className="tag warn" title="Small pools move a lot on small trades"> thin</span>}</td>
          <td data-label="24h volume" className="num">{compactUsd(coin.volume24hUsd)}</td>
        </tr>)}
      </tbody></table>}
  </section>;
}

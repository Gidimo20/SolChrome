'use client';
import { useState } from 'react';
import ArbitragePanel from './ArbitragePanel';
import DexPools from './DexPools';
import PriceChart from './PriceChart';
import Scanner from './Scanner';
import WhaleList from './WhaleList';
import { WatchButton } from './Watchlist';
import { usePolling } from '@/hooks/usePolling';
import { compactUsd, percent, shortAddress, usd } from '@/lib/format';

type Token = { name: string; symbol: string; image: string | null; coingeckoId: string | null; priceUsd: number | null; change24hPct: number | null; volume24hUsd: number | null; liquidityUsd: number | null; marketCapUsd: number | null };

export default function TokenView({ mint }: { mint: string }) {
  const [token, setToken] = useState<Token | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  usePolling(async () => {
    try {
      const response = await fetch('/api/token?mint=' + mint);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setToken(data); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Token data unavailable.'); }
  }, 30_000, mint);

  async function copy(text: string, label: string) {
    try { await navigator.clipboard.writeText(text); setCopied(label + ' copied'); }
    catch { setCopied('Copy failed'); }
  }

  return <div className="stack">
    <section className="panel">
      <div className="row between">
        <div className="asset">{token?.image ? <img src={token.image} alt="" /> : <span className="avatar">{token?.symbol.slice(0, 2) || '?'}</span>}
          <span><h1>{token ? token.name : 'Token'}</h1><small className="mono">{token?.symbol} · {shortAddress(mint)}</small></span></div>
        <div className="row">
          <button type="button" className="btn sm" onClick={() => copy(mint, 'Address')}>Copy address</button>
          <button type="button" className="btn sm" onClick={() => copy(location.href, 'Link')}>Share</button>
          {token && <WatchButton asset={{ mint, name: token.name, symbol: token.symbol }} />}
        </div>
      </div>
      {copied && <p className="small up" role="status">{copied}</p>}
      {error && <p className="error">{error}</p>}
      {token && <div className="stats" style={{ marginTop: 14 }}>
        <div className="stat">Price<strong>{usd(token.priceUsd)}</strong><span className={(token.change24hPct || 0) >= 0 ? 'up' : 'down'}>{percent(token.change24hPct)} 24h</span></div>
        <div className="stat">24h volume<strong>{compactUsd(token.volume24hUsd)}</strong></div>
        <div className="stat">Liquidity<strong>{compactUsd(token.liquidityUsd)}</strong></div>
        <div className="stat">Market cap<strong>{compactUsd(token.marketCapUsd)}</strong></div>
      </div>}
    </section>
    {token?.coingeckoId && <PriceChart coinId={token.coingeckoId} title={token.symbol + ' price'} />}
    <ArbitragePanel mint={mint} />
    <DexPools mint={mint} />
    <Scanner mint={mint} />
    <WhaleList mint={mint} />
  </div>;
}

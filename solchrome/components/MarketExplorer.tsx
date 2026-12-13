'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { compactUsd, shortAddress, usd } from '@/lib/format';

type Asset = { mint: string; name: string; symbol: string; image?: string | null; assetType: string; priceUsd: number; volume24hUsd: number; underlyingName?: string; issuer?: string };
const kinds = [['all', 'All'], ['token', 'Tokens'], ['stock', 'Stocks'], ['etf', 'ETFs'], ['commodity', 'Commodities']];

export default function MarketExplorer({ initial = '' }: { initial?: string }) {
  const [catalogue, setCatalogue] = useState<Asset[] | null>(null);
  const [found, setFound] = useState<Asset[]>([]);
  const [query, setQuery] = useState(initial);
  const [kind, setKind] = useState('all');
  const [shown, setShown] = useState(50);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/assets').then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setCatalogue(data.assets || []);
    }).catch(cause => { setCatalogue([]); setError(cause instanceof Error ? cause.message : 'The catalogue is unavailable.'); });
  }, []);

  // One box searches the catalogue instantly and then asks the pool index for long-tail tokens.
  useEffect(() => {
    const term = query.trim();
    setFound([]); setShown(50);
    if (term.length < 2) return setSearching(false);
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/token-search?q=' + encodeURIComponent(term), { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setFound([...(data.pools || []).map((item: Asset) => ({ ...item, assetType: 'token' })), ...(data.rwaTokens || [])]);
        setError('');
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Search failed.');
      }
      if (!controller.signal.aborted) setSearching(false);
    }, 400);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [query]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase().replace(/^\$/, '');
    const all = new Map((catalogue || []).map(asset => [asset.mint, asset]));
    for (const asset of found) if (!all.has(asset.mint)) all.set(asset.mint, asset);
    const matches = [...all.values()].filter(asset => (kind === 'all' || asset.assetType === kind)
      && (!term || [asset.name, asset.symbol, asset.mint, asset.underlyingName || '', asset.issuer || ''].some(text => text.toLowerCase().includes(term))));
    // Exact ticker first, then ticker prefix, then the busiest.
    const rank = (asset: Asset) => { const symbol = asset.symbol.toLowerCase().replace(/^\$/, ''); return !term ? 0 : symbol === term ? 2 : symbol.startsWith(term) ? 1 : 0; };
    return matches.sort((a, b) => rank(b) - rank(a) || b.volume24hUsd - a.volume24hUsd);
  }, [catalogue, found, query, kind]);

  return <section className="panel">
    <input aria-label="Search tokens" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name, ticker or mint address" />
    <div className="row" style={{ margin: '12px 0' }}>
      {kinds.map(([value, label]) => <button type="button" key={value} className={'btn sm' + (kind === value ? ' active' : '')} aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>)}
      <span className="small muted">{catalogue === null ? 'Loading catalogue…' : visible.length.toLocaleString() + ' results'}{searching ? ' · searching pools…' : ''}</span>
    </div>
    {error && <p className="error">{error}</p>}
    {!visible.length ? <div className="empty">{catalogue === null || searching ? 'Loading…' : 'Nothing matches that search.'}</div> :
      <table className="table"><thead><tr><th>Token</th><th className="num">Price</th><th className="num">24h volume</th></tr></thead><tbody>
        {visible.slice(0, shown).map(asset => <tr key={asset.mint}>
          <td className="lead"><Link className="asset" href={'/token/' + asset.mint} prefetch={false}>{asset.image ? <img src={asset.image} alt="" loading="lazy" /> : <span className="avatar">{asset.symbol.slice(0, 2)}</span>}
            <span><strong>{asset.name}</strong><small>{asset.symbol} · {asset.assetType === 'token' ? shortAddress(asset.mint) : asset.assetType.toUpperCase() + (asset.issuer ? ' · ' + asset.issuer : '')}</small></span></Link></td>
          <td data-label="Price" className="num">{usd(asset.priceUsd || null)}</td>
          <td data-label="24h volume" className="num">{compactUsd(asset.volume24hUsd)}</td>
        </tr>)}
      </tbody></table>}
    {visible.length > shown && <button type="button" className="btn" style={{ marginTop: 12 }} onClick={() => setShown(shown + 100)}>Show more</button>}
    <p className="note">Covers tokens CoinGecko has indexed, not every mint on Solana.</p>
  </section>;
}

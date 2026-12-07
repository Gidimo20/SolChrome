'use client';

import { useEffect, useMemo, useState } from 'react';

type AssetType = 'stock' | 'etf' | 'commodity' | 'rwa';
type SolanaAsset = {
  id: string;
  name: string;
  symbol: string;
  image: string | null;
  mint: string;
  assetType: AssetType;
  categories: string[];
  priceUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
  change24hPct: number;
};
type DiscoveryResponse = {
  assets?: SolanaAsset[];
  message?: string;
  limitations?: string;
  error?: string;
};

const money = (value: number) => value.toLocaleString('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: value < 1 ? 6 : 2,
});
const compact = (value: number) => value >= 1_000_000
  ? '$' + (value / 1_000_000).toFixed(2) + 'm'
  : value >= 1_000 ? '$' + (value / 1_000).toFixed(1) + 'k' : '$' + value.toFixed(0);

export default function AssetDiscovery({ onSelectMint }: { onSelectMint: (mint: string) => void }) {
  const [assets, setAssets] = useState<SolanaAsset[]>([]);
  const [filter, setFilter] = useState<'all' | AssetType>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/assets', { signal: controller.signal, cache: 'no-store' });
        const data: DiscoveryResponse = await response.json();
        if (!response.ok) throw new Error(data.error || 'Tokenized asset discovery is unavailable.');
        setAssets(Array.isArray(data.assets) ? data.assets : []);
        setMessage(data.message || '');
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load tokenized assets.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, []);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return assets.filter(asset => {
      const matchesType = filter === 'all' || asset.assetType === filter;
      const matchesQuery = !term || asset.name.toLowerCase().includes(term)
        || asset.symbol.toLowerCase().includes(term) || asset.mint.toLowerCase().includes(term);
      return matchesType && matchesQuery;
    });
  }, [assets, filter, query]);

  return <section className="panel asset-discovery" id="tokenized-assets">
    <div className="panel-head">
      <div><div className="eyebrow">COINGECKO · SOLANA ASSET DISCOVERY</div><h2>Tokenized assets on Solana</h2><p>Find Solana representations of stocks, ETFs, commodities and other real-world assets.</p></div>
      <span className="chart-source">RWA SCAN</span>
    </div>
    <div className="asset-discovery-tools">
      <input aria-label="Search tokenized assets" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search stock, ticker or Solana mint…" />
      <div className="asset-filters" role="group" aria-label="Filter tokenized asset type">
        {(['all', 'stock', 'etf', 'commodity', 'rwa'] as const).map(value =>
          <button type="button" key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
            {value === 'all' ? 'All' : value === 'etf' ? 'ETFs' : value === 'rwa' ? 'Other RWAs' : value[0].toUpperCase() + value.slice(1) + (value === 'stock' ? 's' : 's')}
          </button>
        )}
      </div>
    </div>
    {loading && <div className="spread-empty">Discovering tokenized assets with verified Solana contract addresses…</div>}
    {error && <div className="spread-empty error-text">{error}</div>}
    {!loading && !error && visible.length === 0 && <div className="spread-empty">{assets.length ? 'No assets match this search or filter.' : message || 'No matching Solana tokenized assets were returned by CoinGecko.'}</div>}
    {!!visible.length && <div className="asset-discovery-list">
      {visible.map(asset => <article className="asset-discovery-row" key={asset.mint}>
        <div className="asset-discovery-identity">
          {asset.image ? <img src={asset.image} alt="" loading="lazy" /> : <span className="asset-placeholder">{asset.symbol.slice(0, 2) || 'R'}</span>}
          <span><strong>{asset.name}</strong><small>{asset.symbol} · {asset.assetType.toUpperCase()} · {asset.id}</small></span>
        </div>
        <div className="asset-discovery-metric"><small>PRICE</small><strong>{asset.priceUsd > 0 ? money(asset.priceUsd) : '—'}</strong></div>
        <div className="asset-discovery-metric"><small>24H VOLUME</small><strong>{compact(asset.volume24hUsd)}</strong></div>
        <button type="button" className="asset-scan-btn" onClick={() => onSelectMint(asset.mint)}>Check on SolChrome ↗</button>
      </article>)}
    </div>}
    <p className="fine-print">CoinGecko-indexed assets only. A tokenized stock or fund is not necessarily direct ownership of the underlying security. Select an asset to inspect its Solana DEX pools in the market scanner.</p>
  </section>;
}

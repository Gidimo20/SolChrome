'use client';

import { useEffect, useMemo, useState } from 'react';
import BinanceNetworkCheck from '@/components/BinanceNetworkCheck';
import ArbitrageMonitor from '@/components/ArbitrageMonitor';

type AssetType = 'token' | 'stock' | 'etf' | 'commodity' | 'rwa';
type SolanaAsset = {
  id: string;
  rwaId: string;
  underlyingName: string;
  issuer: string;
  issuerId: string | null;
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
type CexMarket = { exchange: string; exchangeId: string; pair: string; baseAsset: string; targetAsset: string; priceUsd: number; volume24hUsd: number; bidAskSpreadPct: number; trustScore: string; lastTradeAt: string | null; tradeUrl: string | null };
type CrossVenue = { buyVenue: string; sellVenue: string; buyPriceUsd: number; sellPriceUsd: number; grossSpreadUsdPerToken: number; grossSpreadPct: number; dexLiquidityUsd: number; dexVolume24hUsd: number; cexVolume24hUsd: number; cexTrustScore: string; classification: string };
type OrderBook = { exchange: string; exchangeId: string; pair: string; quoteAsset: string; bestBid: number; bestAsk: number; spreadPct: number; bidDepthQuote: number; askDepthQuote: number; levels: number; fetchedAt: string };
type ExecutionEstimate = { buyExchange: string; sellExchange: string; buyPair: string; sellPair: string; tradeSizeUsd: number; tokenQuantity: number; buyAveragePriceUsd: number; sellAveragePriceUsd: number; buyCostUsd: number; sellProceedsUsd: number; grossProfitUsd: number; grossProfitPct: number; feeBps: number | null; estimatedFeesUsd: number | null; estimatedNetProfitUsd: number | null; feeStatus: 'configured' | 'not_configured'; classification: string };
type DexCexEstimate = { direction: 'JUPITER_BUY_CEX_SELL' | 'CEX_BUY_JUPITER_SELL'; buyVenue: string; sellVenue: string; cexPair: string; tradeSizeUsd: number; tokenQuantity: number; buyCostUsd: number; sellProceedsUsd: number; grossProfitUsd: number; grossProfitPct: number; cexFeeBps: number | null; estimatedCexFeeUsd: number | null; estimatedNetProfitUsd: number | null; jupiterPriceImpactPct: number | null; classification: string };
type CexResponse = { markets?: CexMarket[]; orderBooks?: OrderBook[]; crossVenue?: CrossVenue | null; executionEstimate?: ExecutionEstimate | null; dexCexEstimate?: DexCexEstimate | null; warnings?: string[]; message?: string; limitation?: string; error?: string };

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
  const [selectedCex, setSelectedCex] = useState<SolanaAsset | null>(null);
  const [cexMarkets, setCexMarkets] = useState<CexMarket[]>([]);
  const [orderBooks, setOrderBooks] = useState<OrderBook[]>([]);
  const [executionEstimate, setExecutionEstimate] = useState<ExecutionEstimate | null>(null);
  const [dexCexEstimate, setDexCexEstimate] = useState<DexCexEstimate | null>(null);
  const [cexLoading, setCexLoading] = useState(false);
  const [cexError, setCexError] = useState('');
  const [cexMessage, setCexMessage] = useState('');
  const [crossVenue, setCrossVenue] = useState<CrossVenue | null>(null);
  const [cexWarnings, setCexWarnings] = useState<string[]>([]);
  const [tradeSizeInput, setTradeSizeInput] = useState('1000');
  const [tradeSizeError, setTradeSizeError] = useState('');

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

  async function loadCexMarkets(asset: SolanaAsset, sizeUsd = 1000, force = false) {
    if (selectedCex?.id === asset.id && !force) {
      setSelectedCex(null); setCexMarkets([]); setOrderBooks([]); setExecutionEstimate(null); setDexCexEstimate(null); setCexError(''); setCexMessage(''); setCrossVenue(null); setExecutionEstimate(null); setDexCexEstimate(null); setCexWarnings([]);
      return;
    }
    setSelectedCex(asset); setCexMarkets([]); setOrderBooks([]); setExecutionEstimate(null); setDexCexEstimate(null); setCexError(''); setCexMessage(''); setCrossVenue(null); setCexWarnings([]); setCexLoading(true);
    try {
      const response = await fetch('/api/asset-markets?coinId=' + encodeURIComponent(asset.id) + '&mint=' + encodeURIComponent(asset.mint) + '&symbol=' + encodeURIComponent(asset.symbol) + '&tradeSizeUsd=' + encodeURIComponent(String(sizeUsd)), { cache: 'no-store' });
      const data: CexResponse = await response.json();
      if (!response.ok) throw new Error(data.error || 'Exchange markets are unavailable.');
      setCexMarkets(Array.isArray(data.markets) ? data.markets : []);
      setOrderBooks(Array.isArray(data.orderBooks) ? data.orderBooks : []);
      setExecutionEstimate(data.executionEstimate || null);
      setDexCexEstimate(data.dexCexEstimate || null);
      setCrossVenue(data.crossVenue || null);
      setCexWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setCexMessage(data.message || '');
    } catch (cause) {
      setCrossVenue(null); setCexWarnings([]);
      setCexError(cause instanceof Error ? cause.message : 'Could not load exchange markets.');
    } finally { setCexLoading(false); }
  }

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return assets.filter(asset => {
      const matchesType = filter === 'all' || asset.assetType === filter;
      const matchesQuery = !term || asset.name.toLowerCase().includes(term)
        || asset.symbol.toLowerCase().includes(term) || asset.mint.toLowerCase().includes(term)
        || asset.underlyingName.toLowerCase().includes(term) || asset.issuer.toLowerCase().includes(term)
        || asset.rwaId.toLowerCase().includes(term);
      return matchesType && matchesQuery;
    });
  }, [assets, filter, query]);

  return <section className="panel asset-discovery" id="tokenized-assets">
    <div className="panel-head">
      <div><div className="eyebrow">COINGECKO · SOLANA ASSET DISCOVERY</div><h2>Solana assets & exchange markets</h2><p>Browse Solana-native tokens alongside tokenized stocks, ETFs, commodities and other RWAs.</p></div>
      <span className="chart-source">SOLANA MARKET INDEX</span>
    </div>
    <div className="asset-discovery-tools">
      <input aria-label="Search tokenized assets" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search stock, ticker or Solana mint…" />
      <div className="asset-filters" role="group" aria-label="Filter tokenized asset type">
        {(['all', 'token', 'stock', 'etf', 'commodity', 'rwa'] as const).map(value =>
          <button type="button" key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
            {value === 'all' ? 'All assets' : value === 'token' ? 'Solana tokens' : value === 'stock' ? 'Stocks' : value === 'etf' ? 'ETFs' : value === 'commodity' ? 'Commodities' : 'Other RWAs'}
          </button>
        )}
      </div>
    </div>
    {loading && <div className="spread-empty">Discovering tokenized assets with verified Solana contract addresses…</div>}
    {error && <div className="spread-empty error-text">{error}</div>}
    {!loading && !error && visible.length === 0 && <div className="spread-empty">{assets.length ? 'No assets match this search or filter.' : message || 'No matching Solana tokenized assets were returned by CoinGecko.'}</div>}
    {!!visible.length && <><div className="asset-list-summary"><strong>{visible.length.toLocaleString()} assets</strong><span>Scrollable market catalogue · up to 1,250 CoinGecko candidates checked · {assets.length.toLocaleString()} Solana mints indexed</span></div><div className="asset-discovery-list">
      {visible.map(asset => <article className="asset-discovery-row" key={asset.mint}>
        <div className="asset-discovery-identity">
          {asset.image ? <img src={asset.image} alt="" loading="lazy" /> : <span className="asset-placeholder">{asset.symbol.slice(0, 2) || 'R'}</span>}
          <span><strong>{asset.underlyingName} · {asset.name}</strong><small>{asset.symbol} · {asset.assetType === 'token' ? 'SOLANA TOKEN' : asset.assetType.toUpperCase()} · {asset.issuer}{asset.rwaId ? ' · ' + asset.rwaId : ''}</small></span>
        </div>
        <div className="asset-discovery-metric"><small>PRICE</small><strong>{asset.priceUsd > 0 ? money(asset.priceUsd) : '—'}</strong></div>
        <div className="asset-discovery-metric"><small>24H VOLUME</small><strong>{compact(asset.volume24hUsd)}</strong></div>
        <div className="asset-row-actions">
          <button type="button" className="asset-scan-btn" onClick={() => onSelectMint(asset.mint)}>Check on SolChrome ↗</button>
          <button type="button" className="asset-markets-btn" onClick={() => { setTradeSizeInput('1000'); setTradeSizeError(''); loadCexMarkets(asset, 1000); }}>{selectedCex?.id === asset.id ? 'Hide CEX' : 'CEX markets'}</button>
        </div>
      </article>)}
    </div></>}
    {selectedCex && <div className="cex-market-panel">
      <div className="cex-market-heading"><strong>{selectedCex.name} · Centralized exchange markets</strong><span>COINGECKO TICKERS</span></div>
      <form className="trade-size-control" onSubmit={event => {
        event.preventDefault();
        const size = Number(tradeSizeInput);
        if (!Number.isFinite(size) || size < 10 || size > 100000) {
          setTradeSizeError('Enter a trade size between $10 and $100,000.');
          return;
        }
        setTradeSizeError('');
        loadCexMarkets(selectedCex, size, true);
      }}>
        <label htmlFor="asset-trade-size">SIMULATED TRADE SIZE (USD)</label>
        <div><span>$</span><input id="asset-trade-size" type="number" min="10" max="100000" step="10" value={tradeSizeInput} onChange={event => setTradeSizeInput(event.target.value)} /><button type="submit" disabled={cexLoading}> {cexLoading ? 'Updating…' : 'Recalculate'} </button></div>
        <small>Applies to CEX depth and Jupiter DEX↔CEX quote estimates. Range: $10–$100,000.</small>
        {tradeSizeError && <small className="error-text">{tradeSizeError}</small>}
      </form>
      <ArbitrageMonitor coinId={selectedCex.id} mint={selectedCex.mint} symbol={selectedCex.symbol}
        tradeSizeUsd={Number(tradeSizeInput) || 1000} executionEstimate={executionEstimate}
        dexCexEstimate={dexCexEstimate} loading={cexLoading} />
      {cexLoading && <div className="spread-empty">Loading exchange tickers and Solana pool comparison…</div>}
      {crossVenue && <div className="cross-venue-spread">
        <span>INDICATIVE CROSS-VENUE SPREAD</span><strong>{crossVenue.grossSpreadPct.toFixed(3)}%</strong>
        <div>BUY {crossVenue.buyVenue} · SELL {crossVenue.sellVenue}</div>
        <small>{money(crossVenue.buyPriceUsd)} → {money(crossVenue.sellPriceUsd)} · {compact(crossVenue.dexLiquidityUsd)} DEX liquidity · {compact(crossVenue.cexVolume24hUsd)} CEX volume · {crossVenue.cexTrustScore} trust</small>
        <small>Gross last-trade price difference only — before fees, slippage and transfer checks</small>
      </div>}
      {executionEstimate && <div className="cross-venue-spread">
        <span>ORDER-BOOK DEPTH ESTIMATE · ${executionEstimate.tradeSizeUsd.toLocaleString()} NOTIONAL</span>
        <strong>{executionEstimate.feeStatus === 'configured' && executionEstimate.estimatedNetProfitUsd !== null ? money(executionEstimate.estimatedNetProfitUsd) : money(executionEstimate.grossProfitUsd)} {executionEstimate.feeStatus === 'configured' ? 'estimated net' : 'gross before fees'}</strong>
        <div>BUY {executionEstimate.buyExchange} · SELL {executionEstimate.sellExchange}</div>
        <small>{executionEstimate.tokenQuantity.toLocaleString(undefined, { maximumFractionDigits: 8 })} tokens · buy avg {money(executionEstimate.buyAveragePriceUsd)} · sell avg {money(executionEstimate.sellAveragePriceUsd)}</small>
        <small>Buy cost {money(executionEstimate.buyCostUsd)} · sell proceeds {money(executionEstimate.sellProceedsUsd)} · gross {money(executionEstimate.grossProfitUsd)} ({executionEstimate.grossProfitPct.toFixed(3)}%)</small>
        <small>{executionEstimate.feeStatus === 'configured' ? 'Estimated CEX taker fees: ' + money(executionEstimate.estimatedFeesUsd || 0) + ' at ' + executionEstimate.feeBps + ' bps per side.' : 'CEX fee assumption not configured; this is gross P&L before fees.'}</small>
        <small>Depth-based snapshot estimate only. Excludes transfers, latency, network availability, taxes and unfilled-order risk.</small>
      </div>}
      {dexCexEstimate && <div className="cross-venue-spread">
        <span>JUPITER DEX ↔ CEX QUOTE ESTIMATE · ${dexCexEstimate.tradeSizeUsd.toLocaleString()} NOTIONAL</span>
        <strong>{dexCexEstimate.estimatedNetProfitUsd !== null ? money(dexCexEstimate.estimatedNetProfitUsd) : money(dexCexEstimate.grossProfitUsd)} {dexCexEstimate.estimatedNetProfitUsd !== null ? 'estimated after configured CEX fee' : 'gross before CEX fees'}</strong>
        <div>BUY {dexCexEstimate.buyVenue} · SELL {dexCexEstimate.sellVenue}</div>
        <small>{dexCexEstimate.tokenQuantity.toLocaleString(undefined, { maximumFractionDigits: 8 })} tokens · {dexCexEstimate.cexPair}</small>
        <small>Buy cost {money(dexCexEstimate.buyCostUsd)} · sell proceeds {money(dexCexEstimate.sellProceedsUsd)} · gross {money(dexCexEstimate.grossProfitUsd)} ({dexCexEstimate.grossProfitPct.toFixed(3)}%)</small>
        <small>{dexCexEstimate.estimatedCexFeeUsd !== null ? 'Estimated CEX fee: ' + money(dexCexEstimate.estimatedCexFeeUsd) + ' at ' + dexCexEstimate.cexFeeBps + ' bps on the CEX leg.' : 'CEX fee assumption not configured; displayed P&L is gross before CEX fees.'}</small>
        <small>{dexCexEstimate.jupiterPriceImpactPct !== null ? 'Jupiter quoted price impact: ' + dexCexEstimate.jupiterPriceImpactPct.toFixed(4) + '%.' : 'Jupiter quote returned no price-impact field.'} Jupiter route quote + CEX order-book snapshot; excludes wallet/priority fees, transfers, latency and network availability.</small>
      </div>}
      {cexWarnings.map((warning, index) => <p className="fine-print" key={index}>{warning}</p>)}
      {cexError && <div className="spread-empty error-text">{cexError}</div>}
      {!cexLoading && !cexError && cexMarkets.length === 0 && <div className="spread-empty">{cexMessage || 'No matching centralized-exchange markets were returned.'}</div>}
      {cexMarkets.length > 0 && <div className="cex-market-list">
        {cexMarkets.map((market, index) => <div className="cex-market-row" key={market.exchangeId + market.pair + index}>
          <strong>{market.exchange}</strong><span>{market.pair}</span><b>{money(market.priceUsd)}</b><small>{compact(market.volume24hUsd)} 24h vol · {market.trustScore} trust</small>
          <div className="cex-market-actions">
            {market.tradeUrl ? <a href={market.tradeUrl} target="_blank" rel="noreferrer">Open ↗</a> : <span>—</span>}
            {market.exchangeId === 'binance' && (market.baseAsset.toUpperCase() === selectedCex.symbol.toUpperCase() || market.targetAsset.toUpperCase() === selectedCex.symbol.toUpperCase()) && <BinanceNetworkCheck coin={market.baseAsset.toUpperCase() === selectedCex.symbol.toUpperCase() ? market.baseAsset : market.targetAsset} mint={selectedCex.mint} />}
          </div>
        </div>)}
      </div>}
      {orderBooks.length > 0 && <div className="cex-market-list">
        <div className="eyebrow search-result-label">LIVE PUBLIC ORDER-BOOK SNAPSHOTS</div>
        {orderBooks.map(book => <div className="cex-market-row" key={book.exchangeId + book.pair + '-depth'}>
          <strong>{book.exchange} · {book.pair}</strong><span>Bid {book.bestBid.toLocaleString()} / Ask {book.bestAsk.toLocaleString()} {book.quoteAsset}</span>
          <b>{book.spreadPct.toFixed(3)}% spread</b>
          <small>Top {book.levels} levels · bid depth {book.bidDepthQuote.toLocaleString(undefined, { maximumFractionDigits: 2 })} {book.quoteAsset} · ask depth {book.askDepthQuote.toLocaleString(undefined, { maximumFractionDigits: 2 })} {book.quoteAsset}</small>
        </div>)}
      </div>}
      <p className="fine-print">CEX tickers are matched to the CoinGecko asset ID, not proof of Solana-network deposit or withdrawal support. Verify the exchange's asset and network before considering any transfer.</p>
    </div>}
    <p className="fine-print">Discovery includes CoinGecko's Solana ecosystem category where an explicit Solana mint is available, plus a bounded tokenized-RWA catalogue. It can include exchange-listed Solana-native assets such as JUP, MET and RAY when indexed by CoinGecko; it is not a complete registry of every mint or every exchange listing. CEX ticker availability is checked separately and does not prove Solana deposit/withdrawal support.</p>
  </section>;
}

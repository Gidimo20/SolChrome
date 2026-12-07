'use client';

import { FormEvent, useState } from 'react';
import BinanceNetworkCheck from '@/components/BinanceNetworkCheck';
import ArbitrageMonitor from '@/components/ArbitrageMonitor';
import OpportunityWatchlist, { type WatchedAsset } from '@/components/OpportunityWatchlist';

type PoolResult = {
  mint: string; name: string; symbol: string; coingeckoId: string | null;
  poolAddress: string; poolName: string; dex: string; priceUsd: number;
  liquidityUsd: number; volume24hUsd: number; change24hPct: number;
  quoteSymbol: string; poolCreatedAt: string | null;
};
type RwaTokenResult = {
  mint: string; name: string; symbol: string; coingeckoId: string; rwaId: string;
  underlyingName: string; issuer: string; assetType: string; image: string | null;
  priceUsd: number; volume24hUsd: number;
};
type SearchResponse = { pools?: PoolResult[]; rwaTokens?: RwaTokenResult[]; message?: string; limitation?: string; warnings?: string[]; error?: string };
type CexLookup = { mint: string; name: string; symbol: string; coingeckoId: string | null };
type CexMarket = { exchange: string; exchangeId: string; pair: string; baseAsset: string; targetAsset: string; priceUsd: number; volume24hUsd: number; bidAskSpreadPct: number; trustScore: string; lastTradeAt: string | null; tradeUrl: string | null };
type CrossVenue = { buyVenue: string; sellVenue: string; buyPriceUsd: number; sellPriceUsd: number; grossSpreadUsdPerToken: number; grossSpreadPct: number; dexLiquidityUsd: number; dexVolume24hUsd: number; cexVolume24hUsd: number; cexTrustScore: string; classification: string };
type OrderBook = { exchange: string; exchangeId: string; pair: string; quoteAsset: string; bestBid: number; bestAsk: number; spreadPct: number; bidDepthQuote: number; askDepthQuote: number; levels: number; fetchedAt: string };
type ExecutionEstimate = { buyExchange: string; sellExchange: string; buyPair: string; sellPair: string; tradeSizeUsd: number; tokenQuantity: number; buyAveragePriceUsd: number; sellAveragePriceUsd: number; buyCostUsd: number; sellProceedsUsd: number; grossProfitUsd: number; grossProfitPct: number; feeBps: number | null; estimatedFeesUsd: number | null; estimatedNetProfitUsd: number | null; feeStatus: 'configured' | 'not_configured'; classification: string };
type DexCexEstimate = { direction: 'JUPITER_BUY_CEX_SELL' | 'CEX_BUY_JUPITER_SELL'; buyVenue: string; sellVenue: string; cexPair: string; tradeSizeUsd: number; tokenQuantity: number; buyCostUsd: number; sellProceedsUsd: number; grossProfitUsd: number; grossProfitPct: number; cexFeeBps: number | null; estimatedCexFeeUsd: number | null; estimatedNetProfitUsd: number | null; jupiterPriceImpactPct: number | null; classification: string };
type CexResponse = { markets?: CexMarket[]; orderBooks?: OrderBook[]; crossVenue?: CrossVenue | null; executionEstimate?: ExecutionEstimate | null; dexCexEstimate?: DexCexEstimate | null; warnings?: string[]; message?: string; error?: string };

const usd = (value: number) => value.toLocaleString('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: value < 0.01 ? 8 : value < 1 ? 5 : 3,
});
const compact = (value: number) => value >= 1_000_000
  ? '$' + (value / 1_000_000).toFixed(2) + 'm'
  : value >= 1_000 ? '$' + (value / 1_000).toFixed(1) + 'k' : '$' + value.toFixed(0);

export default function SolanaTokenSearch({ onSelectMint }: { onSelectMint: (mint: string) => void }) {
  const [query, setQuery] = useState('');
  const [pools, setPools] = useState<PoolResult[]>([]);
  const [rwaTokens, setRwaTokens] = useState<RwaTokenResult[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [searched, setSearched] = useState(false);
  const [selectedCex, setSelectedCex] = useState<CexLookup | null>(null);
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
  const [watchlist, setWatchlist] = useState<WatchedAsset[]>([]);
  const [watchlistMessage, setWatchlistMessage] = useState('');

  function addToWatchlist(asset: WatchedAsset) {
    setWatchlistMessage('');
    setWatchlist(current => {
      if (current.some(item => item.mint === asset.mint)) {
        setWatchlistMessage(asset.symbol + ' is already in your watchlist.');
        return current;
      }
      if (current.length >= 5) {
        setWatchlistMessage('The watchlist is limited to five assets to protect provider quotas. Remove one before adding another.');
        return current;
      }
      return [...current, asset];
    });
  }

  async function loadCexMarkets(pool: CexLookup, sizeUsd = 1000, force = false) {
    if (!pool.coingeckoId) return;
    if (selectedCex?.mint === pool.mint && !force) {
      setSelectedCex(null); setCexMarkets([]); setOrderBooks([]); setExecutionEstimate(null); setDexCexEstimate(null); setCexError(''); setCexMessage(''); setCrossVenue(null); setExecutionEstimate(null); setDexCexEstimate(null); setCexWarnings([]);
      return;
    }
    setSelectedCex(pool); setCexMarkets([]); setOrderBooks([]); setExecutionEstimate(null); setDexCexEstimate(null); setCexError(''); setCexMessage(''); setCrossVenue(null); setCexWarnings([]); setCexLoading(true);
    try {
      const response = await fetch('/api/asset-markets?coinId=' + encodeURIComponent(pool.coingeckoId) + '&mint=' + encodeURIComponent(pool.mint) + '&symbol=' + encodeURIComponent(pool.symbol) + '&tradeSizeUsd=' + encodeURIComponent(String(sizeUsd)), { cache: 'no-store' });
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

  async function search(event: FormEvent) {
    event.preventDefault();
    const value = query.trim();
    if (value.length < 2) { setError('Enter a token name, symbol or Solana mint address.'); return; }
    setLoading(true); setError(''); setMessage(''); setSearched(true);
    setPools([]); setRwaTokens([]); setWarnings([]);
    setSelectedCex(null); setCexMarkets([]); setOrderBooks([]); setExecutionEstimate(null); setDexCexEstimate(null); setCexError(''); setCexMessage('');
    try {
      const response = await fetch('/api/token-search?q=' + encodeURIComponent(value), { cache: 'no-store' });
      const data: SearchResponse = await response.json();
      if (!response.ok) throw new Error(data.error || 'Solana token search failed.');
      setPools(Array.isArray(data.pools) ? data.pools : []);
      setRwaTokens(Array.isArray(data.rwaTokens) ? data.rwaTokens : []);
      setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setMessage(data.message || '');
    } catch (cause) {
      setPools([]);
      setRwaTokens([]);
      setWarnings([]);
      setError(cause instanceof Error ? cause.message : 'Could not search Solana tokens.');
    } finally { setLoading(false); }
  }

  return <section className="panel asset-discovery" id="solana-token-search">
    <div className="panel-head"><div><div className="eyebrow">COINGECKO ONCHAIN · GECKOTERMINAL</div><h2>Search Solana tokens</h2><p>Search by token name, ticker or mint address, including long-tail assets with indexed liquidity pools.</p></div><span className="chart-source">TOKEN SEARCH</span></div>
    <OpportunityWatchlist assets={watchlist} onRemove={mint => setWatchlist(current => current.filter(asset => asset.mint !== mint))} />
    {watchlistMessage && <p className="fine-print error-text">{watchlistMessage}</p>}
    <form className="market-search token-search-form" onSubmit={search}>
      <input aria-label="Search Solana tokens" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. BONK, JUP, token name or mint address…" />
      <button type="submit" disabled={loading}>{loading ? 'Searching…' : 'Search tokens'}</button>
    </form>
    {error && <div className="spread-empty error-text">{error}</div>}
    {!error && searched && !loading && pools.length === 0 && rwaTokens.length === 0 && <div className="spread-empty">{message || 'No matching indexed Solana pools or tokenized assets were found.'}</div>}
    {rwaTokens.length > 0 && <><div className="eyebrow search-result-label">TOKENIZED STOCKS & RWAs ON SOLANA</div><div className="asset-discovery-list">
      {rwaTokens.map(token => <article className="asset-discovery-row token-search-row" key={token.mint}>
        <div className="asset-discovery-identity">
          {token.image ? <img src={token.image} alt="" loading="lazy" /> : <span className="asset-placeholder">{token.symbol.slice(0, 2) || 'R'}</span>}
          <span><strong>{token.underlyingName} · {token.name}</strong><small>{token.symbol} · {token.assetType.toUpperCase()} · {token.issuer}</small></span>
        </div>
        <div className="asset-discovery-metric"><small>TOKEN PRICE</small><strong>{token.priceUsd > 0 ? usd(token.priceUsd) : '—'}</strong></div>
        <div className="asset-discovery-metric"><small>24H VOLUME</small><strong>{compact(token.volume24hUsd)}</strong></div>
        <div className="asset-row-actions">
          <button type="button" className="asset-scan-btn" onClick={() => onSelectMint(token.mint)}>Scan this mint ↗</button>
          <button type="button" className="asset-markets-btn" onClick={() => { setTradeSizeInput('1000'); setTradeSizeError(''); loadCexMarkets(token, 1000); }}>{selectedCex?.mint === token.mint ? 'Hide CEX' : 'CEX markets'}</button>
          <button type="button" className="asset-markets-btn" onClick={() => addToWatchlist({ mint: token.mint, name: token.underlyingName + ' · ' + token.name, symbol: token.symbol, coinId: token.coingeckoId })}>{watchlist.some(item => item.mint === token.mint) ? 'Added to monitor' : 'Monitor'}</button>
        </div>
      </article>)}
    </div></>}
    {pools.length > 0 && <><div className="eyebrow search-result-label">SOLANA DEX POOLS</div><div className="asset-discovery-list">
      {pools.map(pool => <article className="asset-discovery-row token-search-row" key={pool.mint + ':' + pool.poolAddress}>
        <div className="asset-discovery-identity"><span className="asset-placeholder">{pool.symbol.slice(0, 2) || '◎'}</span><span><strong>{pool.name} ({pool.symbol})</strong><small>{pool.dex || 'Solana DEX'} · {pool.poolName || pool.poolAddress.slice(0, 8)}</small></span></div>
        <div className="asset-discovery-metric"><small>PRICE USD</small><strong>{pool.priceUsd > 0 ? usd(pool.priceUsd) : '—'}</strong></div>
        <div className="asset-discovery-metric"><small>LIQUIDITY</small><strong>{compact(pool.liquidityUsd)}</strong></div>
        <div className="asset-row-actions">
          <button type="button" className="asset-scan-btn" onClick={() => onSelectMint(pool.mint)}>Scan this mint ↗</button>
          {pool.coingeckoId && <button type="button" className="asset-markets-btn" onClick={() => { setTradeSizeInput('1000'); setTradeSizeError(''); loadCexMarkets(pool, 1000); }}>{selectedCex?.mint === pool.mint ? 'Hide CEX' : 'CEX markets'}</button>}
          {pool.coingeckoId && <button type="button" className="asset-markets-btn" onClick={() => addToWatchlist({ mint: pool.mint, name: pool.name, symbol: pool.symbol, coinId: pool.coingeckoId as string })}>{watchlist.some(item => item.mint === pool.mint) ? 'Added to monitor' : 'Monitor'}</button>}
        </div>
      </article>)}
    </div></>}
    {warnings.map((warning, index) => <p className="fine-print" key={index}>{warning}</p>)}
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
        <label htmlFor="search-trade-size">SIMULATED TRADE SIZE (USD)</label>
        <div><span>$</span><input id="search-trade-size" type="number" min="10" max="100000" step="10" value={tradeSizeInput} onChange={event => setTradeSizeInput(event.target.value)} /><button type="submit" disabled={cexLoading}> {cexLoading ? 'Updating…' : 'Recalculate'} </button></div>
        <small>Applies to CEX depth and Jupiter DEX↔CEX quote estimates. Range: $10–$100,000.</small>
        {tradeSizeError && <small className="error-text">{tradeSizeError}</small>}
      </form>
      {selectedCex.coingeckoId && <ArbitrageMonitor coinId={selectedCex.coingeckoId} mint={selectedCex.mint}
        symbol={selectedCex.symbol} tradeSizeUsd={Number(tradeSizeInput) || 1000}
        executionEstimate={executionEstimate} dexCexEstimate={dexCexEstimate} loading={cexLoading} />}
      {cexLoading && <div className="spread-empty">Loading exchange tickers and Solana pool comparison…</div>}
      {crossVenue && <div className="cross-venue-spread">
        <span>INDICATIVE CROSS-VENUE SPREAD</span><strong>{crossVenue.grossSpreadPct.toFixed(3)}%</strong>
        <div>BUY {crossVenue.buyVenue} · SELL {crossVenue.sellVenue}</div>
        <small>{usd(crossVenue.buyPriceUsd)} → {usd(crossVenue.sellPriceUsd)} · {compact(crossVenue.dexLiquidityUsd)} DEX liquidity · {compact(crossVenue.cexVolume24hUsd)} CEX volume · {crossVenue.cexTrustScore} trust</small>
        <small>Gross last-trade price difference only — before fees, slippage and transfer checks</small>
      </div>}
      {executionEstimate && <div className="cross-venue-spread">
        <span>ORDER-BOOK DEPTH ESTIMATE · ${executionEstimate.tradeSizeUsd.toLocaleString()} NOTIONAL</span>
        <strong>{executionEstimate.feeStatus === 'configured' && executionEstimate.estimatedNetProfitUsd !== null ? usd(executionEstimate.estimatedNetProfitUsd) : usd(executionEstimate.grossProfitUsd)} {executionEstimate.feeStatus === 'configured' ? 'estimated net' : 'gross before fees'}</strong>
        <div>BUY {executionEstimate.buyExchange} · SELL {executionEstimate.sellExchange}</div>
        <small>{executionEstimate.tokenQuantity.toLocaleString(undefined, { maximumFractionDigits: 8 })} tokens · buy avg {usd(executionEstimate.buyAveragePriceUsd)} · sell avg {usd(executionEstimate.sellAveragePriceUsd)}</small>
        <small>Buy cost {usd(executionEstimate.buyCostUsd)} · sell proceeds {usd(executionEstimate.sellProceedsUsd)} · gross {usd(executionEstimate.grossProfitUsd)} ({executionEstimate.grossProfitPct.toFixed(3)}%)</small>
        <small>{executionEstimate.feeStatus === 'configured' ? 'Estimated CEX taker fees: ' + usd(executionEstimate.estimatedFeesUsd || 0) + ' at ' + executionEstimate.feeBps + ' bps per side.' : 'CEX fee assumption not configured; this is gross P&L before fees.'}</small>
        <small>Depth-based snapshot estimate only. Excludes transfers, latency, network availability, taxes and unfilled-order risk.</small>
      </div>}
      {dexCexEstimate && <div className="cross-venue-spread">
        <span>JUPITER DEX ↔ CEX QUOTE ESTIMATE · ${dexCexEstimate.tradeSizeUsd.toLocaleString()} NOTIONAL</span>
        <strong>{dexCexEstimate.estimatedNetProfitUsd !== null ? usd(dexCexEstimate.estimatedNetProfitUsd) : usd(dexCexEstimate.grossProfitUsd)} {dexCexEstimate.estimatedNetProfitUsd !== null ? 'estimated after configured CEX fee' : 'gross before CEX fees'}</strong>
        <div>BUY {dexCexEstimate.buyVenue} · SELL {dexCexEstimate.sellVenue}</div>
        <small>{dexCexEstimate.tokenQuantity.toLocaleString(undefined, { maximumFractionDigits: 8 })} tokens · {dexCexEstimate.cexPair}</small>
        <small>Buy cost {usd(dexCexEstimate.buyCostUsd)} · sell proceeds {usd(dexCexEstimate.sellProceedsUsd)} · gross {usd(dexCexEstimate.grossProfitUsd)} ({dexCexEstimate.grossProfitPct.toFixed(3)}%)</small>
        <small>{dexCexEstimate.estimatedCexFeeUsd !== null ? 'Estimated CEX fee: ' + usd(dexCexEstimate.estimatedCexFeeUsd) + ' at ' + dexCexEstimate.cexFeeBps + ' bps on the CEX leg.' : 'CEX fee assumption not configured; displayed P&L is gross before CEX fees.'}</small>
        <small>{dexCexEstimate.jupiterPriceImpactPct !== null ? 'Jupiter quoted price impact: ' + dexCexEstimate.jupiterPriceImpactPct.toFixed(4) + '%.' : 'Jupiter quote returned no price-impact field.'} Jupiter route quote + CEX order-book snapshot; excludes wallet/priority fees, transfers, latency and network availability.</small>
      </div>}
      {cexWarnings.map((warning, index) => <p className="fine-print" key={index}>{warning}</p>)}
      {cexError && <div className="spread-empty error-text">{cexError}</div>}
      {!cexLoading && !cexError && cexMarkets.length === 0 && <div className="spread-empty">{cexMessage || 'No matching centralized-exchange markets were returned.'}</div>}
      {cexMarkets.length > 0 && <div className="cex-market-list">{cexMarkets.map((market, index) => <div className="cex-market-row" key={market.exchangeId + market.pair + index}>
        <strong>{market.exchange}</strong><span>{market.pair}</span><b>{usd(market.priceUsd)}</b><small>{compact(market.volume24hUsd)} 24h vol · {market.trustScore} trust</small>
        <div className="cex-market-actions">
          {market.tradeUrl ? <a href={market.tradeUrl} target="_blank" rel="noreferrer">Open ↗</a> : <span>—</span>}
          {market.exchangeId === 'binance' && (market.baseAsset.toUpperCase() === selectedCex.symbol.toUpperCase() || market.targetAsset.toUpperCase() === selectedCex.symbol.toUpperCase()) && <BinanceNetworkCheck coin={market.baseAsset.toUpperCase() === selectedCex.symbol.toUpperCase() ? market.baseAsset : market.targetAsset} mint={selectedCex.mint} />}
        </div>
      </div>)}</div>}
      {orderBooks.length > 0 && <div className="cex-market-list">
        <div className="eyebrow search-result-label">LIVE PUBLIC ORDER-BOOK SNAPSHOTS</div>
        {orderBooks.map(book => <div className="cex-market-row" key={book.exchangeId + book.pair + '-depth'}>
          <strong>{book.exchange} · {book.pair}</strong><span>Bid {book.bestBid.toLocaleString()} / Ask {book.bestAsk.toLocaleString()} {book.quoteAsset}</span>
          <b>{book.spreadPct.toFixed(3)}% spread</b>
          <small>Top {book.levels} levels · bid depth {book.bidDepthQuote.toLocaleString(undefined, { maximumFractionDigits: 2 })} {book.quoteAsset} · ask depth {book.askDepthQuote.toLocaleString(undefined, { maximumFractionDigits: 2 })} {book.quoteAsset}</small>
        </div>)}
      </div>}
      <p className="fine-print">Exchange tickers are matched to the CoinGecko token ID. They do not establish Solana deposit or withdrawal support.</p>
    </div>}
    <p className="fine-print">Results are indexed Solana liquidity pools, not a complete registry of every token mint. A token without an indexed pool may not appear. Pool prices and liquidity are indicative and are not executable quotes.</p>
  </section>;
}

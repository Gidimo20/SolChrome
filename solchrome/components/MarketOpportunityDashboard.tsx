'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import CoinGeckoOnchainInsights from '@/components/CoinGeckoOnchainInsights';

type Candidate = {
  mint: string; name: string; symbol: string; coinId: string;
  liquidityUsd: number; volume24hUsd: number; dex: string;
};
type Estimate = {
  source: string; buy: string; sell: string; gross: number; net: number | null;
  grossPct: number; tradeSizeUsd: number;
};
type Row = { asset: Candidate; estimate: Estimate | null; status: string; checkedAt: string; warning: string; cexVenues: string[]; dexVenues: string[] };
type MarketEstimate = {
  buyExchange?: string; sellExchange?: string; buyVenue?: string; sellVenue?: string;
  grossProfitUsd?: number; grossProfitPct?: number; estimatedNetProfitUsd?: number | null; tradeSizeUsd?: number;
};
type MarketResponse = {
  fetchedAt?: string; executionEstimate?: MarketEstimate | null;
  dexCexEstimate?: MarketEstimate | null;
  dexDexSpreads?: Array<{ buyVenue?: string; sellVenue?: string; grossSpreadUsdPerToken?: number; grossSpreadPct?: number }>;
  markets?: Array<{ exchange?: string }>;
  dexMarkets?: Array<{ exchange?: string }>;
  warnings?: string[]; error?: string;
};
type DiscoveryResponse = { assets?: Candidate[]; error?: string; fetchedAt?: string; warnings?: string[]; limitation?: string };
const money = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 3 });

export default function MarketOpportunityDashboard({ onSelectMint }: { onSelectMint: (mint: string) => void }) {
  const [minimumLiquidity, setMinimumLiquidity] = useState('25000');
  const [minimumVolume, setMinimumVolume] = useState('10000');
  const [minimumNetProfit, setMinimumNetProfit] = useState('1');
  const [tradeSize, setTradeSize] = useState('1000');
  const [intervalSeconds, setIntervalSeconds] = useState('1');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('Discovering eligible Solana assets…');
  const [discoveredAt, setDiscoveredAt] = useState('');
  const [lastScan, setLastScan] = useState('');
  const [alerts, setAlerts] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const previousQualified = useRef<Record<string, boolean>>({});
  const previousAssets = useRef<Record<string, Candidate>>({});
  const [scanVersion, setScanVersion] = useState(0);

  const enableAlerts = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setAlertMessage('Browser notifications are not supported in this browser.');
      return;
    }
    const permission = await Notification.requestPermission();
    setAlerts(permission === 'granted');
    setAlertMessage(permission === 'granted' ? 'New qualifying opportunity alerts enabled.' : 'Notification permission was not granted.');
  }, []);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    const scan = async () => {
      if (!active) return;
      setLoading(true);
      const liquidity = Number(minimumLiquidity);
      const volume = Number(minimumVolume);
      const profit = Number(minimumNetProfit);
      const size = Number(tradeSize);
      const validFilters = Number.isFinite(liquidity) && liquidity >= 0 && liquidity <= 1000000000
        && Number.isFinite(volume) && volume >= 0 && volume <= 1000000000;
      const validSize = Number.isFinite(size) && size >= 10 && size <= 100000;
      if (!validFilters || !Number.isFinite(profit) || profit < 0 || profit > 100000 || !validSize) {
        setMessage('Enter valid filters: liquidity/volume $0–$1B, trade size $10–$100,000 and net threshold $0–$100,000.');
        setLoading(false);
        return;
      }
      try {
        const discoveryParams = new URLSearchParams({ minLiquidityUsd: String(liquidity), minVolume24hUsd: String(volume) });
        const discoveryResponse = await fetch('/api/opportunity-discovery?' + discoveryParams.toString(), { cache: 'no-store', signal: controller.signal });
        const discovery = await discoveryResponse.json() as DiscoveryResponse;
        if (!discoveryResponse.ok) throw new Error(discovery.error || 'Automatic discovery failed.');
        if (!active) return;
        const discoveredCandidates = discovery.assets || [];
        const discoveredMints = new Set(discoveredCandidates.map(asset => asset.mint));
        const carryForward = Object.values(previousAssets.current).filter(asset => previousQualified.current[asset.mint] && !discoveredMints.has(asset.mint));
        const candidates = [...discoveredCandidates, ...carryForward].slice(0, 20);
        previousAssets.current = Object.fromEntries(candidates.map(asset => [asset.mint, asset]));
        setDiscoveredAt(discovery.fetchedAt || new Date().toISOString());
        if (!candidates.length) {
          setRows([]);
          setMessage('No CoinGecko-indexed Solana pools passed the current liquidity and volume filters.');
          setLastScan(new Date().toISOString());
          return;
        }
        const nextRows: Row[] = [];
        for (let index = 0; index < candidates.length; index += 2) {
          const batch = candidates.slice(index, index + 2);
          const results = await Promise.all(batch.map(async asset => {
            try {
              const params = new URLSearchParams({
                coinId: asset.coinId, mint: asset.mint, symbol: asset.symbol, tradeSizeUsd: String(size),
              });
              const response = await fetch('/api/asset-markets?' + params.toString(), { cache: 'no-store', signal: controller.signal });
              const data = await response.json() as MarketResponse;
              if (!response.ok) throw new Error(data.error || 'Market analysis unavailable.');
              const estimates: Estimate[] = [];
              if (data.executionEstimate) {
                const item = data.executionEstimate;
                estimates.push({ source: 'CEX ↔ CEX', buy: item.buyExchange || 'CEX', sell: item.sellExchange || 'CEX',
                  gross: Number(item.grossProfitUsd || 0), net: item.estimatedNetProfitUsd ?? null,
                  grossPct: Number(item.grossProfitPct || 0), tradeSizeUsd: Number(item.tradeSizeUsd || size) });
              }
              if (data.dexCexEstimate) {
                const item = data.dexCexEstimate;
                estimates.push({ source: 'Jupiter DEX ↔ CEX', buy: item.buyVenue || 'Jupiter/CEX', sell: item.sellVenue || 'CEX/Jupiter',
                  gross: Number(item.grossProfitUsd || 0), net: item.estimatedNetProfitUsd ?? null,
                  grossPct: Number(item.grossProfitPct || 0), tradeSizeUsd: Number(item.tradeSizeUsd || size) });
              }
              const bestDexDex = data.dexDexSpreads?.[0];
              if (bestDexDex) {
                estimates.push({ source: 'DEX ↔ DEX · indicative pool spread',
                  buy: bestDexDex.buyVenue || 'Solana DEX', sell: bestDexDex.sellVenue || 'Solana DEX',
                  gross: Number(bestDexDex.grossSpreadUsdPerToken || 0), net: null,
                  grossPct: Number(bestDexDex.grossSpreadPct || 0), tradeSizeUsd: size });
              }
              const net = estimates.filter(item => item.net !== null).sort((a, b) => (b.net || 0) - (a.net || 0));
              const best = net[0] || estimates.sort((a, b) => b.gross - a.gross)[0] || null;
              const qualifies = Boolean(best && best.net !== null && best.net >= profit);
              const hadQualified = previousQualified.current[asset.mint] || false;
              const status = qualifies ? hadQualified ? 'Above net-profit threshold' : 'New opportunity detected'
                : hadQualified ? 'Opportunity disappeared' : best?.net === null ? 'Net profit unverified' : best ? 'Below threshold' : 'No depth-based estimate';
              if (qualifies && !hadQualified && alerts && typeof window !== 'undefined'
                && 'Notification' in window && Notification.permission === 'granted') {
                new Notification('SolChrome: ' + asset.symbol + ' opportunity', {
                  body: (best?.source || 'Market route') + ' · estimated net ' + money(best?.net || 0),
                });
              }
              previousQualified.current[asset.mint] = qualifies;
              return { asset, estimate: best, status, checkedAt: data.fetchedAt || new Date().toISOString(),
                warning: (data.warnings || []).join(' '),
                cexVenues: [...new Set((data.markets || []).map(market => market.exchange || '').filter(Boolean))],
                dexVenues: [...new Set((data.dexMarkets || []).map(market => market.exchange || '').filter(Boolean))] };
            } catch (error) {
              return { asset, estimate: null, status: 'Snapshot unavailable', checkedAt: new Date().toISOString(),
                warning: error instanceof Error ? error.message : 'Market snapshot failed.', cexVenues: [], dexVenues: [] };
            }
          }));
          if (!active) return;
          nextRows.push(...results);
          setRows([...nextRows]);
        }
        if (active) {
          setMessage([...(discovery.warnings || []), discovery.limitation || ''].filter(Boolean).join(' '));
          setLastScan(new Date().toISOString());
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : 'Market-wide scan failed.');
      } finally {
        if (active) {
          setLoading(false);
          // Schedule the next scan only after this scan has completed. This avoids
          // overlapping requests and prevents a stale interval from blocking a new scan.
          timer = setTimeout(scan, Number(intervalSeconds) * 1000);
        }
      }
    };
    scan();
    return () => {
      active = false;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [minimumLiquidity, minimumVolume, minimumNetProfit, tradeSize, intervalSeconds, alerts, scanVersion]);

  const qualifiedCount = rows.filter(row => row.estimate?.net !== null && row.estimate && row.estimate.net >= Number(minimumNetProfit)).length;
  const rankedRows = [...rows].sort((a, b) => {
    const av = a.estimate?.net ?? a.estimate?.gross ?? Number.NEGATIVE_INFINITY;
    const bv = b.estimate?.net ?? b.estimate?.gross ?? Number.NEGATIVE_INFINITY;
    return bv - av;
  });

  return <><section className="market-opportunity-dashboard" id="opportunities">
    <div className="market-opportunity-head">
      <div className="market-radar-title">
        <span className="eyebrow">AUTOMATIC SOLANA DISCOVERY</span>
        <h2>Market-wide opportunity radar</h2>
        <p>Find and compare potential arbitrage routes across discovered Solana assets.</p>
      </div>
      <div className="market-radar-head-meta">
        <span className="market-radar-count">{qualifiedCount} NET-QUALIFIED</span>
        <span className={loading ? "market-radar-live scanning" : "market-radar-live"}><i />{loading ? "SCANNING" : "MONITORING"}</span>
      </div>
    </div>
    <div className="market-radar-controls">
      <label>MIN DEX LIQUIDITY (USD)<input type="number" min="0" max="1000000000" value={minimumLiquidity} onChange={event => setMinimumLiquidity(event.target.value)} /></label>
      <label>MIN 24H VOLUME (USD)<input type="number" min="0" max="1000000000" value={minimumVolume} onChange={event => setMinimumVolume(event.target.value)} /></label>
      <label>TRADE SIZE (USD)<input type="number" min="10" max="100000" value={tradeSize} onChange={event => setTradeSize(event.target.value)} /></label>
      <label>MIN NET PROFIT (USD)<input type="number" min="0" max="100000" step="0.1" value={minimumNetProfit} onChange={event => setMinimumNetProfit(event.target.value)} /></label>
      <label>SCAN INTERVAL<select value={intervalSeconds} onChange={event => setIntervalSeconds(event.target.value)}>
        <option value="1">1 second</option><option value="5">5 seconds</option><option value="15">15 seconds</option>
      </select></label>
    </div>
    <div className="market-radar-actions">
      <button type="button" className="market-radar-primary" onClick={() => setScanVersion(value => value + 1)} disabled={loading}>{loading ? 'Scanning…' : '↻ Scan now'}</button>
      <button type="button" onClick={enableAlerts} disabled={alerts}>{alerts ? 'Alerts enabled' : 'Enable alerts'}</button>
      <span>{loading ? 'Checking markets' : lastScan ? 'Updated ' + new Date(lastScan).toLocaleTimeString() : 'Waiting for first scan'}</span>
      {alertMessage && <small>{alertMessage}</small>}
    </div>
    <div className="market-radar-summary">
      <div><span>ASSETS CHECKED</span><strong>{rows.length}</strong></div>
      <div><span>NET QUALIFIED</span><strong>{qualifiedCount}</strong></div>
      <div><span>LAST DISCOVERY</span><strong>{discoveredAt ? new Date(discoveredAt).toLocaleTimeString() : '—'}</strong></div>
    </div>
    {message && <details className="market-radar-notice"><summary>Discovery sources & coverage notes</summary><p>{message}</p></details>}
    <div className="market-radar-results-head"><div><h3>Discovered opportunities</h3><p>Ranked by estimated net return where fee data is configured.</p></div><span>{rankedRows.length} ASSETS</span></div>
    {rankedRows.length > 0 ? <div className="market-radar-list">
      <div className="market-radar-columns"><span>ASSET</span><span>DEX LIQUIDITY</span><span>24H VOLUME</span><span>BEST ESTIMATE</span><span>STATUS</span><span /></div>
      {rankedRows.map((row, index) => <article className="market-radar-row" key={row.asset.mint}>
        <div className="market-radar-asset"><strong><em>#{index + 1}</em> {row.asset.name} <small>({row.asset.symbol})</small></strong><span>{row.asset.dex || 'Solana DEX'} · {row.asset.mint.slice(0, 6)}…{row.asset.mint.slice(-5)}</span>
          {(row.cexVenues.length > 0 || row.dexVenues.length > 0) && <small className="market-radar-venue-coverage">CEX: {row.cexVenues.join(', ') || '—'} · DEX: {row.dexVenues.join(', ') || '—'}</small>}
        </div>
        <div className="market-radar-metric"><small>DEX LIQUIDITY</small><strong>{money(row.asset.liquidityUsd)}</strong></div>
        <div className="market-radar-metric"><small>24H VOLUME</small><strong>{money(row.asset.volume24hUsd)}</strong></div>
        <div className="market-radar-estimate">{row.estimate ? <><b>{row.estimate.net === null ? money(row.estimate.gross) + ' gross' : money(row.estimate.net) + ' net'}</b><small>{row.estimate.source}</small><small>{row.estimate.buy} → {row.estimate.sell}</small><small>{row.estimate.source.startsWith('DEX ↔ DEX') ? 'Pool spread / token' : 'Gross'} {money(row.estimate.gross)} ({row.estimate.grossPct.toFixed(3)}%)</small></> : <small>{row.warning || 'No order-book estimate returned'}</small>}</div>
        <span className={row.status.includes('Above') || row.status.includes('New opportunity') ? 'market-radar-status qualified' : 'market-radar-status'}>{row.status}</span>
        <button type="button" className="market-radar-inspect" onClick={() => onSelectMint(row.asset.mint)}>Inspect <span>↗</span></button>
      </article>)}
    </div> : <div className="market-radar-empty"><strong>{loading ? 'Discovering Solana markets…' : 'No eligible assets found'}</strong><span>{loading ? 'The radar is checking indexed pools and exchange depth.' : 'Try lowering the liquidity or volume filters, then scan again.'}</span></div>}
    <div className="market-radar-footer"><span>Up to 20 assets per scan · two concurrent checks</span><span>Snapshots are indicative, not executable quotes.</span></div>
    <details className="market-radar-disclaimer"><summary>How the radar works & important limitations</summary><p>Discovery combines CoinGecko trending search, indexed Solana token pools and a bounded RWA catalogue sample. Candidates need an indexed Solana pool and CoinGecko asset ID to pass the liquidity and volume filters. A net-qualified status is possible only when SOLCHROME_CEX_TAKER_FEE_BPS is configured. Provider snapshots are not synchronized or guaranteed fills and exclude transfer/withdrawal costs, wallet and priority fees, taxes, latency and token restrictions. DEX-to-DEX pool spreads are indicative price differences, not executable route quotes or net profit estimates. No orders are placed.</p></details>
  </section><CoinGeckoOnchainInsights /></>;
}

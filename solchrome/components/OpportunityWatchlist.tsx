'use client';

import { useEffect, useRef, useState } from 'react';

export type WatchedAsset = { mint: string; name: string; symbol: string; coinId: string };
type Estimate = { source: string; buy: string; sell: string; gross: number; net: number | null; grossPct: number; tradeSizeUsd: number };
type WatchResult = { mint: string; checkedAt: string; estimate: Estimate | null; status: string; error?: string };
type ApiEstimate = { buyExchange?: string; sellExchange?: string; buyVenue?: string; sellVenue?: string; grossProfitUsd?: number; grossProfitPct?: number; estimatedNetProfitUsd?: number | null; tradeSizeUsd?: number };
type ApiResponse = { fetchedAt?: string; executionEstimate?: ApiEstimate | null; dexCexEstimate?: ApiEstimate | null; warnings?: string[]; error?: string };
const money = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 3 });

export default function OpportunityWatchlist({ assets, onRemove }: { assets: WatchedAsset[]; onRemove: (mint: string) => void }) {
  const [minimumProfit, setMinimumProfit] = useState('1');
  const [refreshSeconds, setRefreshSeconds] = useState('120');
  const [tradeSizeUsd, setTradeSizeUsd] = useState('1000');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [results, setResults] = useState<Record<string, WatchResult>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [lastScan, setLastScan] = useState('');
  const inFlight = useRef(false);
  const previousAbove = useRef<Record<string, boolean>>({});

  async function enableAlerts() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationMessage('Browser notifications are not supported.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationsEnabled(permission === 'granted');
      setNotificationMessage(permission === 'granted' ? 'Alerts enabled for newly detected opportunities.' : 'Notification permission was not granted.');
    } catch {
      setNotificationMessage('Could not enable browser notifications.');
    }
  }

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const runScan = async () => {
      if (inFlight.current || !assets.length) return;
      inFlight.current = true;
      setRefreshing(true);
      const threshold = Number(minimumProfit);
      const validThreshold = Number.isFinite(threshold) && threshold >= 0 && threshold <= 100000;
      const notional = Number(tradeSizeUsd);
      const validNotional = Number.isFinite(notional) && notional >= 10 && notional <= 100000;
      const nextResults: Record<string, WatchResult> = {};
      try {
        for (let index = 0; index < assets.length; index += 2) {
          const batch = assets.slice(index, index + 2);
          const batchResults = await Promise.all(batch.map(async asset => {
            try {
              const params = new URLSearchParams({ coinId: asset.coinId, mint: asset.mint, symbol: asset.symbol, tradeSizeUsd: String(validNotional ? notional : 1000) });
              const response = await fetch('/api/asset-markets?' + params.toString(), { cache: 'no-store' });
              const data = await response.json() as ApiResponse;
              if (!response.ok) throw new Error(data.error || 'Market data unavailable');
              const options: Estimate[] = [];
              if (data.executionEstimate) {
                const item = data.executionEstimate;
                options.push({ source: 'CEX ↔ CEX', buy: item.buyExchange || 'CEX', sell: item.sellExchange || 'CEX',
                  gross: Number(item.grossProfitUsd || 0), net: item.estimatedNetProfitUsd ?? null,
                  grossPct: Number(item.grossProfitPct || 0), tradeSizeUsd: Number(item.tradeSizeUsd || 1000) });
              }
              if (data.dexCexEstimate) {
                const item = data.dexCexEstimate;
                options.push({ source: 'Jupiter DEX ↔ CEX', buy: item.buyVenue || 'Jupiter/CEX', sell: item.sellVenue || 'CEX/Jupiter',
                  gross: Number(item.grossProfitUsd || 0), net: item.estimatedNetProfitUsd ?? null,
                  grossPct: Number(item.grossProfitPct || 0), tradeSizeUsd: Number(item.tradeSizeUsd || 1000) });
              }
              const netOptions = options.filter(item => item.net !== null).sort((a, b) => (b.net || 0) - (a.net || 0));
              const best = netOptions[0] || options.sort((a, b) => b.gross - a.gross)[0] || null;
              const above = Boolean(best && best.net !== null && validThreshold && best.net >= threshold);
              const wasAbove = previousAbove.current[asset.mint] || false;
              const status = above ? 'Above net-profit threshold' : wasAbove ? 'Opportunity disappeared' :
                best && best.net === null ? 'Net profit unverified' : best ? 'Below threshold' : 'No depth-based estimate';
              if (above && !wasAbove && notificationsEnabled && typeof window !== 'undefined'
                && 'Notification' in window && Notification.permission === 'granted' && best) {
                new Notification('SolChrome: ' + asset.symbol + ' opportunity', {
                  body: best.source + ' · estimated net ' + money(best.net || 0) + ' at ' + money(best.tradeSizeUsd) + ' notional',
                });
              }
              previousAbove.current[asset.mint] = above;
              return { mint: asset.mint, checkedAt: data.fetchedAt || new Date().toISOString(), estimate: best, status,
                error: data.warnings?.join(' ') } as WatchResult;
            } catch (error) {
              return { mint: asset.mint, checkedAt: new Date().toISOString(), estimate: null, status: 'Snapshot unavailable',
                error: error instanceof Error ? error.message : 'Market snapshot failed.' } as WatchResult;
            }
          }));
          if (!active) return;
          for (const result of batchResults) nextResults[result.mint] = result;
          setResults(previous => ({ ...previous, ...nextResults }));
        }
        if (active) setLastScan(new Date().toISOString());
      } finally {
        inFlight.current = false;
        if (active) setRefreshing(false);
      }
    };
    if (assets.length) {
      runScan();
      timer = setInterval(runScan, Number(refreshSeconds) * 1000);
    } else {
      setResults({});
      previousAbove.current = {};
    }
    return () => { active = false; if (timer) clearInterval(timer); };
  }, [assets, refreshSeconds, minimumProfit, tradeSizeUsd, notificationsEnabled]);

  return <section className="opportunity-watchlist">
    <div className="watchlist-heading">
      <div><span className="eyebrow">MULTI-ASSET SCANNER</span><strong>Opportunity watchlist</strong>
        <small>Monitor up to five selected Solana assets in parallel</small></div>
      <span className="watchlist-count">{assets.length}/5 ASSETS</span>
    </div>
    <div className="watchlist-alerts"><button type="button" onClick={enableAlerts} disabled={notificationsEnabled}>{notificationsEnabled ? 'Browser alerts enabled' : 'Enable browser alerts'}</button>{notificationMessage && <small>{notificationMessage}</small>}</div>
    <div className="watchlist-controls">
      <label>TRADE SIZE (USD)<input type="number" min="10" max="100000" step="10" value={tradeSizeUsd} onChange={event => setTradeSizeUsd(event.target.value)} /></label>
      <label>MINIMUM NET PROFIT (USD)<input type="number" min="0" max="100000" step="0.1" value={minimumProfit} onChange={event => setMinimumProfit(event.target.value)} /></label>
      <label>SCAN INTERVAL<select value={refreshSeconds} onChange={event => setRefreshSeconds(event.target.value)}>
        <option value="60">60 seconds</option><option value="120">2 minutes</option><option value="300">5 minutes</option>
      </select></label>
    </div>
    {assets.length === 0 && <p className="fine-print">Add assets from the Solana token search results below to start scanning a watchlist.</p>}
    {assets.map(asset => {
      const result = results[asset.mint];
      const estimate = result?.estimate;
      const active = Boolean(estimate && estimate.net !== null && Number.isFinite(Number(minimumProfit)) && estimate.net >= Number(minimumProfit));
      return <article className="watchlist-row" key={asset.mint}>
        <div className="watchlist-asset"><strong>{asset.name} <span>({asset.symbol})</span></strong>
          <small>{asset.mint.slice(0, 7)}…{asset.mint.slice(-6)}</small></div>
        <span className={active ? 'watchlist-status watchlist-active' : 'watchlist-status'}>{result?.status || 'Waiting for scan'}</span>
        {estimate && <div className="watchlist-estimate"><b>{estimate.net === null ? money(estimate.gross) + ' gross' : money(estimate.net) + ' estimated net'}</b>
          <small>{estimate.source} · BUY {estimate.buy} / SELL {estimate.sell}</small>
          <small>{'Gross ' + money(estimate.gross) + ' (' + estimate.grossPct.toFixed(3) + '%) · ' + money(estimate.tradeSizeUsd) + ' notional'}</small></div>}
        {result?.error && <small className="watchlist-warning">{result.error}</small>}
        <div className="watchlist-row-foot"><small>{result ? 'Checked ' + new Date(result.checkedAt).toLocaleTimeString() : 'Not checked yet'}</small>
          <button type="button" onClick={() => onRemove(asset.mint)}>Remove</button></div>
      </article>;
    })}
    <div className="watchlist-footer"><span>{refreshing ? 'Scanning watchlist…' : lastScan ? 'Last scan: ' + new Date(lastScan).toLocaleTimeString() : 'Waiting for assets'}</span>
      <span>Auto-refresh every {refreshSeconds}s · Notional {money(Number(tradeSizeUsd) || 1000)}</span></div>
    <p className="fine-print">A net-profit signal is shown only when the configured CEX taker-fee assumption produces a net estimate. Gross-only spreads remain unverified. These are independent provider snapshots, not simultaneous executable liquidity; transfers, exchange deposit/withdrawal status, wallet and priority fees, latency and changing depth can invalidate results. No trades are executed.</p>
  </section>;
}

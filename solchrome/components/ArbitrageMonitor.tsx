'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

type ExecutionEstimate = {
  buyExchange: string; sellExchange: string; tradeSizeUsd: number;
  grossProfitUsd: number; grossProfitPct: number;
  estimatedNetProfitUsd: number | null; feeStatus: 'configured' | 'not_configured';
};
type DexCexEstimate = {
  buyVenue: string; sellVenue: string; tradeSizeUsd: number;
  grossProfitUsd: number; grossProfitPct: number;
  estimatedNetProfitUsd: number | null;
};
type Snapshot = {
  executionEstimate?: ExecutionEstimate | null;
  dexCexEstimate?: DexCexEstimate | null;
  fetchedAt?: string;
  warnings?: string[];
};
type Props = {
  coinId: string;
  mint: string;
  symbol: string;
  tradeSizeUsd: number;
  executionEstimate: ExecutionEstimate | null;
  dexCexEstimate: DexCexEstimate | null;
  loading: boolean;
};

const usd = (value: number) => value.toLocaleString('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 3,
});

function candidates(snapshot: Snapshot) {
  const result: Array<{
    source: string; buy: string; sell: string; gross: number; net: number | null; pct: number;
  }> = [];
  if (snapshot.executionEstimate) {
    const item = snapshot.executionEstimate;
    result.push({
      source: 'CEX ↔ CEX order books', buy: item.buyExchange, sell: item.sellExchange,
      gross: item.grossProfitUsd, net: item.estimatedNetProfitUsd, pct: item.grossProfitPct,
    });
  }
  if (snapshot.dexCexEstimate) {
    const item = snapshot.dexCexEstimate;
    result.push({
      source: 'Jupiter DEX ↔ CEX', buy: item.buyVenue, sell: item.sellVenue,
      gross: item.grossProfitUsd, net: item.estimatedNetProfitUsd, pct: item.grossProfitPct,
    });
  }
  return result;
}

export default function ArbitrageMonitor({
  coinId, mint, symbol, tradeSizeUsd, executionEstimate, dexCexEstimate, loading,
}: Props) {
  const [minimumProfit, setMinimumProfit] = useState('1');
  const [intervalSeconds, setIntervalSeconds] = useState('60');
  const [snapshot, setSnapshot] = useState<Snapshot>({});
  const [lastChecked, setLastChecked] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<Array<{ at: string; label: string }>>([]);
  const [monitorStatus, setMonitorStatus] = useState('Waiting for first refresh');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  const wasAboveThreshold = useRef(false);

  const currentSnapshot = useMemo<Snapshot>(() => ({
    executionEstimate, dexCexEstimate,
  }), [executionEstimate, dexCexEstimate]);
  const displayedSnapshot = lastChecked ? snapshot : currentSnapshot;
  const available = candidates(displayedSnapshot);
  const threshold = Number(minimumProfit);
  const validThreshold = Number.isFinite(threshold) && threshold >= 0 && threshold <= 100000;
  const netCandidates = available.filter(item => item.net !== null);
  const bestNet = netCandidates.sort((a, b) => (b.net || 0) - (a.net || 0))[0];
  const bestGross = available.sort((a, b) => b.gross - a.gross)[0];
  const above = Boolean(bestNet && validThreshold && (bestNet.net || 0) >= threshold);
  const initialStatus = loading && !available.length ? 'Loading first snapshot' :
    !available.length ? 'No route estimate yet' :
    !bestNet ? 'Net profitability unverified' :
    above ? 'Above minimum profit' : 'Below minimum profit';
  const status = error ? 'Latest snapshot unavailable' :
    !available.length ? (monitorStatus === 'Waiting for first refresh' ? initialStatus : monitorStatus) :
    !bestNet ? 'Net profitability unverified' :
    above ? 'Above minimum profit' : 'Below minimum profit';

  async function enableBrowserAlerts() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationMessage('Browser notifications are not supported here.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationsEnabled(permission === 'granted');
      setNotificationMessage(permission === 'granted'
        ? 'Browser alerts enabled for new above-threshold opportunities.'
        : 'Browser notification permission was not granted.');
    } catch {
      setNotificationMessage('Could not enable browser notifications.');
    }
  }

  useEffect(() => {
    setSnapshot({});
    setLastChecked('');
    setError('');
    setHistory([]);
    setMonitorStatus('Waiting for first refresh');
    wasAboveThreshold.current = false;
  }, [coinId, mint, tradeSizeUsd]);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      setRefreshing(true);
      try {
        const params = new URLSearchParams({
          coinId, mint, symbol, tradeSizeUsd: String(tradeSizeUsd),
        });
        const response = await fetch('/api/asset-markets?' + params.toString(), {
          cache: 'no-store',
        });
        const data = await response.json() as Snapshot & { error?: string };
        if (!response.ok) throw new Error(data.error || 'Market snapshot request failed.');
        if (!active) return;
        const next: Snapshot = {
          executionEstimate: data.executionEstimate || null,
          dexCexEstimate: data.dexCexEstimate || null,
          fetchedAt: data.fetchedAt,
          warnings: data.warnings || [],
        };
        const nextCandidates = candidates(next);
        const net = nextCandidates.filter(item => item.net !== null)
          .sort((a, b) => (b.net || 0) - (a.net || 0))[0];
        const nowAbove = Boolean(net && validThreshold && (net.net || 0) >= threshold);
        const label = wasAboveThreshold.current && !nowAbove ? 'Opportunity disappeared' :
          !nextCandidates.length ? 'No route estimate' :
          !net ? 'Net profitability unverified' :
          nowAbove ? 'Above threshold' : 'Below threshold';
        if (nowAbove && !wasAboveThreshold.current && notificationsEnabled
          && typeof window !== 'undefined' && 'Notification' in window
          && Notification.permission === 'granted' && net) {
          new Notification('SolChrome: arbitrage threshold reached', {
            body: net.source + ' · estimated net ' + usd(net.net || 0)
              + ' at ' + usd(tradeSizeUsd) + ' notional',
          });
        }
        wasAboveThreshold.current = nowAbove;
        setMonitorStatus(label);
        setSnapshot(next);
        setLastChecked(next.fetchedAt || new Date().toISOString());
        setError('');
        setHistory(previous => [{ at: new Date().toISOString(), label }, ...previous].slice(0, 8));
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Market snapshot failed.');
      } finally {
        inFlight = false;
        if (active) setRefreshing(false);
      }
    };
    const timer = window.setInterval(refresh, Number(intervalSeconds) * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [coinId, mint, symbol, tradeSizeUsd, intervalSeconds, minimumProfit, validThreshold, threshold]);

  const best = bestNet || bestGross;
  return <section className="arbitrage-monitor" aria-live="polite">
    <div className="arbitrage-monitor-head">
      <div><span className="eyebrow">AUTOMATED SNAPSHOT MONITOR</span><strong>Arbitrage opportunity monitor</strong></div>
      <span className={above ? 'monitor-status monitor-active' : 'monitor-status'}>{status}</span>
    </div>
    <div className="monitor-alert-controls">
      <button type="button" onClick={enableBrowserAlerts} disabled={notificationsEnabled}>
        {notificationsEnabled ? 'Browser alerts enabled' : 'Enable browser alerts'}
      </button>
      {notificationMessage && <small>{notificationMessage}</small>}
    </div>
    <div className="monitor-controls">
      <label>MINIMUM NET PROFIT (USD)
        <input type="number" min="0" max="100000" step="0.1" value={minimumProfit}
          onChange={event => setMinimumProfit(event.target.value)} />
      </label>
      <label>REFRESH INTERVAL
        <select value={intervalSeconds} onChange={event => setIntervalSeconds(event.target.value)}>
          <option value="30">30 seconds</option>
          <option value="60">60 seconds</option>
          <option value="120">2 minutes</option>
          <option value="300">5 minutes</option>
        </select>
      </label>
    </div>
    {best && <div className="monitor-result">
      <span>{best.source || (bestNet ? 'Best verified net estimate' : 'Best available gross estimate')}</span>
      <strong>{best.net === null ? usd(best.gross) + ' gross' : usd(best.net) + ' estimated net'}</strong>
      <small>BUY {best.buy} · SELL {best.sell}</small>
      <small>Gross: {usd(best.gross)} ({best.pct.toFixed(3)}%) · Trade size: {usd(tradeSizeUsd)}</small>
    </div>}
    {!best && <p className="fine-print">Waiting for a usable depth-based or Jupiter route estimate. A gross-only result is not treated as a confirmed net opportunity.</p>}
    <div className="monitor-meta">
      <span>{lastChecked ? 'Last checked: ' + new Date(lastChecked).toLocaleTimeString() : 'Initial snapshot shown; automatic refresh is scheduled'}</span>
      <span>{refreshing ? 'Refreshing…' : 'Auto-refresh enabled'}</span>
    </div>
    {error && <p className="fine-print error-text">{error}</p>}
    {snapshot.warnings?.map((warning, index) => <p className="fine-print" key={index}>{warning}</p>)}
    {history.length > 0 && <details className="monitor-history">
      <summary>Recent monitor checks ({history.length})</summary>
      {history.map((item, index) => <div key={item.at + index}><span>{new Date(item.at).toLocaleTimeString()}</span><b>{item.label}</b></div>)}
    </details>}
    <p className="fine-print">A threshold alert requires a configured CEX taker-fee assumption and an estimated net result. Snapshots are not atomic execution; transfers, wallet fees, priority fees, latency, exchange-specific fees and deposit/withdrawal restrictions may change the outcome. No orders are placed.</p>
  </section>;
}

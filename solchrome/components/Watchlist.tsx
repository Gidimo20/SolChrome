'use client';
import Link from 'next/link';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import NumberField from './NumberField';
import { usePolling } from '@/hooks/usePolling';
import { decideAlert } from '@/lib/alerts';
import { notify } from '@/lib/notify';
import { bestEstimate, fetchAssetMarkets, type Estimate } from '@/lib/estimates';
import { shortAddress, money, usd } from '@/lib/format';

export type Watched = { mint: string; name: string; symbol: string; coinId: string };
type Result = { estimate: Estimate | null; status: string; checkedAt: string };
type Settings = { size: number; minimum: number; seconds: number; fee: number };
type State = {
  assets: Watched[]; results: Record<string, Result>; settings: Settings; alerts: boolean; message: string;
  toggle: (asset: Watched) => void; setSettings: (settings: Settings) => void; enableAlerts: () => void;
};
const Context = createContext<State | null>(null);
const STORE = 'solchrome-watchlist';
const ABOVE = 'Above your threshold';
const LIMITS = { size: [10, 100000], minimum: [0, 100000], fee: [0, 1000], seconds: [60, 300] } as const;

// Saved settings can come from an older version, so anything out of range falls back to the default.
function cleanSettings(saved: Partial<Settings>, defaults: Settings): Settings {
  const next = { ...defaults };
  for (const key of Object.keys(LIMITS) as Array<keyof Settings>) {
    const value = saved[key], [min, max] = LIMITS[key];
    if (typeof value === 'number' && value >= min && value <= max) next[key] = value;
  }
  return next;
}

export function useWatchlist() {
  const value = useContext(Context);
  if (!value) throw new Error('WatchlistProvider is missing.');
  return value;
}

// Lives in the app layout, so scans and alerts continue while you move between pages.
export function WatchlistProvider({ children }: { children: React.ReactNode }) {
  const [assets, setAssets] = useState<Watched[]>([]);
  const [settings, setSettings] = useState<Settings>({ size: 1000, minimum: 1, seconds: 120, fee: 10 });
  const [results, setResults] = useState<Record<string, Result>>({});
  const [alerts, setAlerts] = useState(false);
  const [message, setMessage] = useState('');
  const [loaded, setLoaded] = useState(false);
  const above = useRef<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
      if (Array.isArray(saved.assets)) setAssets(saved.assets.slice(0, 5));
      if (saved.settings) setSettings(current => cleanSettings(saved.settings, current));
    } catch {}
    setAlerts('Notification' in window && Notification.permission === 'granted');
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) try { localStorage.setItem(STORE, JSON.stringify({ assets, settings })); } catch {}
  }, [assets, settings, loaded]);

  usePolling(async current => {
    for (const asset of assets) {
      let result: Result;
      try {
        const data = await fetchAssetMarkets(asset.coinId, asset.mint, settings.size, undefined, settings.fee);
        if (!current()) return;
        const estimate = bestEstimate(data);
        const qualifies = Boolean(estimate && estimate.net !== null && estimate.net >= settings.minimum);
        if (alerts) {
          const decision = decideAlert(Boolean(above.current[asset.mint]), estimate?.net, settings.minimum);
          above.current[asset.mint] = decision.above;
          if (decision.send && !await notify('SolChrome: ' + asset.symbol, 'Estimated net ' + money(estimate!.net!) + ' on ' + usd(settings.size))) {
            setMessage('This browser blocked an alert. Keep this page open to watch for results.');
          }
        }
        result = { estimate, checkedAt: new Date().toISOString(), status: qualifies ? ABOVE
          : !estimate ? (data.warnings?.[0] || 'No estimate') : estimate.net === null ? 'Fees not set, so net is unknown' : 'Below your threshold' };
      } catch (error) {
        result = { estimate: null, checkedAt: new Date().toISOString(), status: error instanceof Error ? error.message : 'Scan failed' };
      }
      if (!current()) return;
      setResults(existing => ({ ...existing, [asset.mint]: result }));
    }
    // A background tab keeps scanning only when alerts need it.
  }, settings.seconds * 1000, JSON.stringify([assets, settings, alerts]), alerts);

  function toggle(asset: Watched) {
    setMessage('');
    if (assets.some(item => item.mint === asset.mint)) setAssets(assets.filter(item => item.mint !== asset.mint));
    else if (assets.length >= 5) setMessage('The watchlist holds five tokens. Remove one first.');
    else setAssets([...assets, asset]);
  }

  async function enableAlerts() {
    if (!('Notification' in window)) return setMessage('This browser does not support notifications.');
    const permission = await Notification.requestPermission();
    setAlerts(permission === 'granted');
    if (permission !== 'granted') setMessage('Notification permission was not granted.');
  }

  return <Context.Provider value={{ assets, results, settings, alerts, message, toggle, setSettings, enableAlerts }}>{children}</Context.Provider>;
}

export function WatchButton({ asset }: { asset: Watched }) {
  const { assets, message, toggle } = useWatchlist();
  const watched = assets.some(item => item.mint === asset.mint);
  return <span className="row">
    <button type="button" className={'btn sm' + (watched ? ' active' : '')} aria-pressed={watched} onClick={() => toggle(asset)}>{watched ? '★ Watching' : '☆ Watch'}</button>
    {message && <span className="small warn">{message}</span>}
  </span>;
}

export function AlertBell() {
  const { assets, results, alerts } = useWatchlist();
  const count = assets.filter(asset => results[asset.mint]?.status === ABOVE).length;
  const label = count ? count + ' watched ' + (count === 1 ? 'token is' : 'tokens are') + ' above your threshold' : 'Watchlist and alerts, ' + (alerts ? 'on' : 'off');
  return <Link className="btn icon-btn bell" href="/arbitrage" aria-label={label} title={label}><Icon name="bell" />{count > 0 && <b aria-hidden="true">{count}</b>}</Link>;
}

function TelegramAlerts() {
  const { assets, settings } = useWatchlist();
  const [available, setAvailable] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/alerts').then(response => response.json()).then(data => setAvailable(Boolean(data.available))).catch(() => {});
  }, []);
  // The link carries the watchlist as it was, so a change needs a new one.
  useEffect(() => setLink(''), [assets, settings]);

  async function create() {
    setError('');
    try {
      const response = await fetch('/api/alerts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assets, size: settings.size, minimum: settings.minimum, fee: settings.fee }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setLink(data.link);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not set up alerts.'); }
  }

  if (!available || !assets.length) return null;
  return <div className="row" style={{ marginBottom: 12 }}>
    {link ? <a className="btn sm primary" href={link} target="_blank" rel="noreferrer">Open Telegram and press Start ↗</a>
      : <button type="button" className="btn sm" onClick={create}>Get these alerts on Telegram</button>}
    <span className="small muted">Checked about every 10 minutes, even with this site closed.</span>
    {error && <span className="small error">{error}</span>}
  </div>;
}

export function WatchlistPanel() {
  const { assets, results, settings, alerts, message, toggle, setSettings, enableAlerts } = useWatchlist();
  const field = (label: string, key: 'size' | 'minimum' | 'fee') =>
    <NumberField label={label} value={settings[key]} min={LIMITS[key][0]} max={LIMITS[key][1]} onCommit={value => setSettings({ ...settings, [key]: value })} />;
  return <section className="panel">
    <div className="panel-head">
      <div><h2>Your watchlist</h2><p>Up to five tokens, saved in this browser and scanned while SolChrome is open.</p></div>
      <button type="button" className="btn sm" onClick={enableAlerts} disabled={alerts}>{alerts ? 'Alerts on' : 'Enable alerts'}</button>
    </div>
    <div className="fields">
      {field('Trade size (USD)', 'size')}
      {field('Fee per side (bps, 10 = 0.10%)', 'fee')}
      {field('Alert when net profit is at least (USD)', 'minimum')}
      <label>Scan every<select value={settings.seconds} onChange={event => setSettings({ ...settings, seconds: Number(event.target.value) })}>
        <option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={300}>5 minutes</option>
      </select></label>
    </div>
    {message && <p className="small warn">{message}</p>}
    <TelegramAlerts />
    {!assets.length ? <div className="empty">Open a token and press “Watch” to add it here.</div> :
      <table className="table"><thead><tr><th>Token</th><th>Route</th><th className="num">Result</th><th>Status</th><th /></tr></thead><tbody>
        {assets.map(asset => {
          const result = results[asset.mint];
          const estimate = result?.estimate;
          return <tr key={asset.mint}>
            <td className="lead"><Link className="asset" href={'/token/' + asset.mint}><span className="avatar">{asset.symbol.slice(0, 2)}</span><span><strong>{asset.symbol}</strong><small>{shortAddress(asset.mint)}</small></span></Link></td>
            <td data-label="Route">{estimate ? estimate.buy + ' → ' + estimate.sell : '—'}</td>
            <td data-label="Result" className="num">{estimate ? (estimate.net === null ? money(estimate.gross) + ' gross' : money(estimate.net) + ' net') : '—'}</td>
            <td data-label="Status" className="small muted">{result ? result.status + ' · ' + new Date(result.checkedAt).toLocaleTimeString() : 'Scanning…'}</td>
            <td className="num"><button type="button" className="btn sm" onClick={() => toggle(asset)}>Remove</button></td>
          </tr>;
        })}
      </tbody></table>}
    <p className="note">Estimates leave out transfer and withdrawal costs and deposit availability. No trades are placed.</p>
  </section>;
}

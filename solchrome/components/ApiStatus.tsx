'use client';

import { useEffect, useState } from 'react';

type ProviderValue = boolean | string;
type Health = { status?: string; timestamp?: string; providers?: Record<string, ProviderValue> };

const labels: Record<string,string> = {
  coinGecko: 'CoinGecko primary market data',
  binanceNetworkVerification: 'Binance Solana network checks',
  helius: 'Helius wallet monitoring',
  jupiterExecution: 'Jupiter swap execution',
  dexScreener: 'DexScreener DEX pool index',
  rugCheck: 'RugCheck token reports',
  sharedChat: 'Supabase shared chat',
  newsBot: 'CoinGecko and RSS news bot',
};

export default function ApiStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health', { cache: 'no-store' }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error('Status endpoint unavailable');
      if (!cancelled) setHealth(data);
    }).catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Unable to read API status.'); });
    return () => { cancelled = true; };
  }, []);

  return <section className="panel api-status-panel">
    <div className="panel-head"><div><div className="eyebrow">SYSTEM CONFIGURATION</div><h2>Integration status</h2><p>Credential presence only — this does not prove a provider is reachable or within quota.</p></div><span className="chart-source">{health?.status === 'ok' ? 'CONFIG READ' : 'CHECKING'}</span></div>
    {error ? <p className="error-text">{error}</p> : <div className="api-status-grid">{Object.entries(labels).map(([key,label]) => {
      const value = health?.providers?.[key];
      const configured = value === true || value === 'configured' || value === 'pro' || value === 'demo' || value === 'public';
      const status = value === 'schema missing' ? 'RUN SQL'
        : value === 'check credentials' ? 'CHECK KEYS'
        : value === 'unavailable' ? 'UNAVAILABLE'
        : value === 'pro' ? 'PRO KEY'
        : value === 'demo' ? 'DEMO KEY'
        : value === 'public' ? 'PUBLIC FALLBACK'
        : configured ? 'CONFIGURED'
        : 'NEEDS SETUP';
      return <div className="api-status-row" key={key}><span className={configured ? 'api-dot ready' : 'api-dot missing'}/><span>{label}</span><b className={configured ? 'positive' : 'api-missing'}>{status}</b></div>;
    })}</div>}
    <p className="fine-print">Set private keys in the deployment environment or local .env.local file. Never paste them into this dashboard.</p>
  </section>;
}

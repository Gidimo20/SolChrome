'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { subscribeLiveSol, getLiveSolSnapshot, getLiveSolServerSnapshot, refreshLiveSol } from '@/lib/live-market-store';
import MarketScanner from '@/components/MarketScanner';
import AssetDiscovery from '@/components/AssetDiscovery';
import SolanaTokenSearch from '@/components/SolanaTokenSearch';
import MarketOpportunityDashboard from '@/components/MarketOpportunityDashboard';
import RiskReport from '@/components/RiskReport';
import SolChart from '@/components/SolChart';
import ApiStatus from '@/components/ApiStatus';
import CommunityChat from '@/components/CommunityChat';
import TrendingTokens, { type TrendingCoin } from '@/components/TrendingTokens';


type WhaleAlert = { wallet: string; label: string; walletTags: string[]; walletType?: string; signature: string; type: string; direction: string; tokenName: string; tokenSymbol: string; tokenAddress: string; solAmount: number; estimatedUsd: number; timestamp: string | null; description: string; venue?: string };
type TrendingResponse = { coins?: TrendingCoin[]; error?: string };
type DashboardView = 'Overview' | 'Markets' | 'Alerts' | 'CA Scanner' | 'Community';
const dashboardViews: { id: DashboardView; icon: string }[] = [
  { id: 'Overview', icon: '◫' },
  { id: 'Markets', icon: '⇄' },
  { id: 'Alerts', icon: '◉' },
  { id: 'CA Scanner', icon: '⬡' },
  { id: 'Community', icon: '◌' },
];
const priceRefreshSeconds = 1;
const money = (n: number) => n ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 5 : 2 }) : '—';

export default function Home() {
  const liveMarket = useSyncExternalStore(subscribeLiveSol, getLiveSolSnapshot, getLiveSolServerSnapshot);
  const [clock, setClock] = useState(Date.now());
  const solPrice = liveMarket?.price || 0;
  const priceSource = liveMarket?.live ? 'CoinGecko stream' : liveMarket ? 'Reconnecting' : 'Connecting';
  const lastUpdated = liveMarket?.emittedAt ? Math.max(0, Math.floor((clock - new Date(liveMarket.emittedAt).getTime()) / 1000)) + 's ago' : 'Waiting for data';
  const [activeTab, setActiveTab] = useState<DashboardView>('Overview');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('solchrome-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      setTheme(savedTheme);
      document.documentElement.dataset.theme = savedTheme;
    }
  }, []);

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem('solchrome-theme', nextTheme);
  }
  const [selectedMarketMint, setSelectedMarketMint] = useState('');
  const [mint, setMint] = useState('');
  const [risk, setRisk] = useState<any>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState('');
  const [whales, setWhales] = useState<WhaleAlert[]>([]);
  const [whaleMessage, setWhaleMessage] = useState('Loading Solana pool trades and wallet labels…');
  const [whaleError, setWhaleError] = useState('');
  const [whalePartial, setWhalePartial] = useState(false);
  const [whaleThreshold, setWhaleThreshold] = useState(100000);
  const [trending, setTrending] = useState<TrendingCoin[]>([]);
  const [trendingMessage, setTrendingMessage] = useState('Loading trending markets…');
  const [trendingRefreshing, setTrendingRefreshing] = useState(false);

  function refreshPrices() { refreshLiveSol(); }

  async function refreshWhales() {
    try {
      const r = await fetch('/api/whales', { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Whale feed unavailable');
      setWhales(d.alerts || []); setWhaleMessage(d.message || ''); setWhaleThreshold(d.thresholdUsd || 100000); setWhalePartial(Number(d.failedTradeFeeds) > 0); setWhaleError('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load CoinGecko Solana trade activity.';
      setWhaleMessage(message); setWhaleError(message); setWhalePartial(false);
    }
  }

  async function refreshTrending(forceRefresh = false) {
    if (forceRefresh) setTrendingRefreshing(true);
    try {
      const r = await fetch(forceRefresh ? '/api/trending?refresh=1' : '/api/trending', { cache: 'no-store' });
      const d: TrendingResponse = await r.json();
      if (!r.ok) throw new Error(d.error || 'Trending feed unavailable');
      setTrending(d.coins || []); setTrendingMessage(d.coins?.length ? '' : 'No trending assets returned.');
    } catch (e) {
      setTrendingMessage(e instanceof Error ? e.message : 'Trending feed unavailable.');
    } finally {
      if (forceRefresh) setTrendingRefreshing(false);
    }
  }

  useEffect(() => {
    refreshWhales(); refreshTrending();
    const clockTimer = setInterval(() => setClock(Date.now()), 1000);
    const whaleTimer = setInterval(refreshWhales, 15000);
    const trendingTimer = setInterval(refreshTrending, 1000);
    return () => { clearInterval(clockTimer); clearInterval(whaleTimer); clearInterval(trendingTimer); };
  }, []);

  const priceLabel = solPrice ? money(solPrice) : 'Connecting…';

  function selectAssetMint(value: string) {
    setSelectedMarketMint(value);
    setMint(value);
  }

  function navigateTo(view: DashboardView) {
    setActiveTab(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function checkRisk(e: React.FormEvent) {
    e.preventDefault(); setRiskLoading(true); setRisk(null); setRiskError('');
    try { const r = await fetch(`/api/rugcheck?mint=${encodeURIComponent(mint.trim())}`); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Could not check token'); setRisk(d); }
    catch (e) { setRiskError(e instanceof Error ? e.message : 'Request failed'); }
    finally { setRiskLoading(false); }
  }


  return <main className="shell">
    <aside className="sidebar">
      <a className="brand" href="#top"><span className="brand-mark">S</span><span>sol<span className="brand-light">chrome</span><small>ON-CHAIN MARKET INTELLIGENCE</small></span></a>
      <div className="side-label">WORKSPACE</div>
      {dashboardViews.map(view => <button key={view.id} type="button" title={view.id} aria-current={activeTab === view.id ? 'page' : undefined} onClick={() => navigateTo(view.id)} className={`nav-item ${activeTab === view.id ? 'selected' : ''}`}><span>{view.icon}</span>{view.id}</button>)}
      <div className="sidebar-bottom"><div className="network-dot"/> Solana Mainnet <span className="online">●</span><p>Built for traders who value clarity.</p><span className="version">SOLCHROME · EARLY ACCESS</span></div>
    </aside>
    <section className="main-area" id="top">
      <header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="slash">/</span><strong>{activeTab}</strong></div><div className="top-actions"><button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}><span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span><span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span></button><span className="live-indicator"><i/> LIVE DATA · 1S STREAM</span></div></header>
      <div className="content">
        {activeTab === 'Overview' && <>
          <section className="hero"><div><div className="eyebrow"><span/> SOLANA MARKET INTELLIGENCE</div><h1>Find the edge.<br/><em>Before the market does.</em></h1><p>Review Solana markets, monitor wallet activity, and use focused workspaces for each task.</p><div className="hero-actions"><button type="button" className="primary-btn" onClick={() => navigateTo('Markets')}>Explore markets <span>↗</span></button><button type="button" className="text-link" onClick={() => navigateTo('Alerts')}>View whale activity →</button></div></div><div className="hero-orbit"><div className="orbit-ring ring-one"/><div className="orbit-ring ring-two"/><div className="orbit-core">◎<small>SOL</small></div><span className="orbit-tag tag-one">DEX DATA</span><span className="orbit-tag tag-two">ON-CHAIN</span><span className="orbit-tag tag-three">LIVE</span></div></section>
          <div className="section-heading"><div><div className="eyebrow">MARKET SNAPSHOT</div><h2>Market overview</h2></div></div>
          <section className="stats-grid !grid-cols-3 max-[1050px]:!grid-cols-2">
            <article className="stat-card featured"><div className="stat-top"><span>SOL / USD</span><span className="stat-icon">◎</span></div><div className="stat-value">{priceLabel}</div><div className="stat-foot"><span className="positive">● LIVE · {priceSource}</span><span>Updated {lastUpdated}</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>SOL 24H CHANGE</span><span className="stat-icon">↕</span></div><div className="stat-value">{liveMarket ? (liveMarket.change24h>=0?'+':'')+liveMarket.change24h.toFixed(2)+'%' : '—'}</div><div className="stat-foot"><span>CoinGecko market data</span><span>24 hours</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>SOL 24H VOLUME</span><span className="stat-icon">◷</span></div><div className="stat-value small-value">{liveMarket ? money(liveMarket.volume24h) : '—'}</div><div className="stat-foot"><span>USD volume</span><span>CoinGecko</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>SOL MARKET CAP</span><span className="stat-icon">⌁</span></div><div className="stat-value small-value">{liveMarket ? money(liveMarket.marketCap) : '—'}</div><div className="stat-foot"><span>Market capitalization</span><span>CoinGecko</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>NETWORK</span><span className="stat-icon">⌘</span></div><div className="stat-value">Solana</div><div className="stat-foot"><span className="positive">● Mainnet</span><span>Chain selected</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>DATA STATUS</span><span className="stat-icon">⌁</span></div><div className="stat-value small-value">{priceSource === 'Unavailable' ? 'Offline' : priceSource === 'Connecting' ? 'Connecting' : 'Connected'}</div><div className="stat-foot"><span className={priceSource === 'Unavailable' ? 'negative' : 'positive'}>● {priceSource === 'Unavailable' ? 'Check API key' : 'Price feed'}</span><span>Source status</span></div></article>
          </section>
          {liveMarket?.sparkline?.length ? <section className="panel overview-sparkline"><div className="panel-head"><div><div className="eyebrow">LIVE PRICE TRACE</div><h2>SOL price sparkline</h2><p>CoinGecko 7-day sparkline, refreshed with the live market snapshot.</p></div><span className="chart-source">COINGECKO</span></div><svg viewBox="0 0 600 90" role="img" aria-label="SOL seven-day price sparkline" preserveAspectRatio="none"><polyline points={liveMarket.sparkline.map((value,index)=>{const min=Math.min(...liveMarket.sparkline);const max=Math.max(...liveMarket.sparkline);const x=(index/(liveMarket.sparkline.length-1))*600;const y=82-((value-min)/(max-min||1))*72;return x.toFixed(1)+','+y.toFixed(1);}).join(' ')} fill="none" stroke="#a8f36a" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg></section> : null}
          <SolChart />
          <TrendingTokens coins={trending} message={trendingMessage} refreshing={trendingRefreshing} onRefresh={() => refreshTrending(true)} />
          <ApiStatus />
        </>}

        {activeTab === 'Markets' && <>
          <div className="view-heading"><div className="eyebrow">MARKET WORKSPACE</div><h1>Discover & compare</h1><p>Explore Solana assets, inspect token markets, and compare DEX and CEX opportunities.</p></div>
          <AssetDiscovery onSelectMint={selectAssetMint} />
          <SolanaTokenSearch onSelectMint={selectAssetMint} />
          <MarketOpportunityDashboard onSelectMint={selectAssetMint} />
          <MarketScanner selectedMint={selectedMarketMint} />
          <article className="panel scanner-panel"><div className="panel-head"><div><div className="eyebrow">ARBITRAGE SCANNER</div><h2>Spread opportunities</h2><p>Potential buy-low / sell-high routes.</p></div><span className="module-letter">M</span></div><div className="scanner-method"><div className="empty-icon">⌁</div><strong>Indicative spread detection is live</strong><p>The DEX comparison above identifies the cheapest and most expensive qualifying pools. A spread is not a guaranteed trade: final execution must include pool fees, slippage, price impact, network costs and a fresh Jupiter quote.</p><a href="#markets">Open live DEX comparison →</a><span className="muted-chip">GROSS SPOT SPREAD · NOT NET PROFIT</span></div></article>
        </>}

        {activeTab === 'Alerts' && <>
          <div className="view-heading"><div className="eyebrow">ON-CHAIN MONITORING</div><h1>Whale alerts</h1><p>Recent large Solana token purchases identified from on-chain pool trades.</p></div>
          <article className="panel whale-panel" id="whales"><div className="panel-head"><div><div className="eyebrow">SOLANA BUY-SIDE WHALE MONITOR</div><h2>Large token purchases</h2><p>On-chain buys of at least $100,000 across monitored high-liquidity Solana pools.</p></div><span className="module-letter purple">◎</span></div>{whaleError && <p className="error-text">{whaleError}</p>}{whales.length ? <><div className="alert-meta">Buy threshold {money(whaleThreshold)} · CoinGecko Onchain trades + Helius wallet enrichment · {whaleMessage}</div><div className="alert-list">{whales.slice(0,12).map(w=><div className="alert-row whale-buy-row" key={w.signature + ':' + w.tokenAddress}><span className="alert-avatar">◎</span><span><strong>{w.label} · Bought {w.tokenSymbol || w.tokenName}</strong><small>{w.tokenName} · {w.walletType || 'Wallet'}{w.walletTags.length ? ' · '+w.walletTags.slice(0,3).join(', ') : ''}</small><small><a href={'https://solscan.io/account/'+w.wallet} target="_blank" rel="noreferrer">Wallet ↗</a> · <a href={'https://solscan.io/tx/'+w.signature} target="_blank" rel="noreferrer">Transaction ↗</a> · {w.timestamp ? new Date(w.timestamp).toLocaleString() : 'Recent'}</small></span><b>{money(w.estimatedUsd)}</b></div>)}</div></> : <div className="empty-state compact"><div className="empty-icon">◉</div><strong>{whaleError ? 'Whale feed unavailable' : whalePartial ? 'Partial whale scan' : 'No $100K+ purchases found in the latest monitored pools'}</strong><p>{whaleMessage}</p></div>}</article>
        </>}
        {activeTab === 'CA Scanner' && <>
          <div className="view-heading"><div className="eyebrow">TOKEN RESEARCH TOOL</div><h1>Contract address scanner</h1><p>Paste a Solana token mint to inspect its risk signals before researching or interacting with it.</p></div>
          <section className="tools-grid">
            <article className="panel" id="safety"><div className="panel-head"><div><div className="eyebrow">SOLANA CA SCANNER</div><h2>Token contract scanner</h2><p>Inspect a token by its Solana contract address (mint).</p></div><span className="tool-icon">⬡</span></div><form className="inline-form" onSubmit={checkRisk}><input value={mint} onChange={e=>setMint(e.target.value)} placeholder="Paste token mint address" required/><button disabled={riskLoading}>{riskLoading ? 'Checking…' : 'Scan contract'}</button></form>{riskError && <p className="error-text">{riskError}</p>}{risk && <RiskReport report={risk} />}<p className="fine-print">Risk indicators are informational and do not guarantee that a token is safe.</p></article>
          </section>
        </>}
        {activeTab === 'Community' && <>
          <div className="view-heading"><div className="eyebrow">COMMUNITY</div><h1>Market chat</h1><p>Discuss market activity with the SolChrome community.</p></div>
          <CommunityChat />
        </>}
        <footer><span>◎ SOLCHROME</span><span>Find Arbitrage. Follow Whales. Trade Smarter.</span><span>Early access · Solana Mainnet</span></footer>
      </div>
    </section>
  </main>;
}

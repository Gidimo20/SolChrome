'use client';

import { useEffect, useState } from 'react';
import { VersionedTransaction } from '@solana/web3.js';
import MarketScanner from '@/components/MarketScanner';
import AssetDiscovery from '@/components/AssetDiscovery';
import SolanaTokenSearch from '@/components/SolanaTokenSearch';
import MarketOpportunityDashboard from '@/components/MarketOpportunityDashboard';
import RiskReport from '@/components/RiskReport';
import SolChart from '@/components/SolChart';
import ApiStatus from '@/components/ApiStatus';
import CommunityChat from '@/components/CommunityChat';
import TrendingTokens, { type TrendingCoin } from '@/components/TrendingTokens';

type InjectedSolanaWallet = { publicKey?: { toString(): string }; connect: () => Promise<{ publicKey: { toString(): string } }>; disconnect?: () => Promise<void> | void; signTransaction: (transaction: VersionedTransaction) => Promise<VersionedTransaction> };
declare global { interface Window { phantom?: { solana?: InjectedSolanaWallet }; solana?: InjectedSolanaWallet; solflare?: InjectedSolanaWallet; backpack?: { solana?: InjectedSolanaWallet } } }
function injectedWallet() { return typeof window === 'undefined' ? null : (window.phantom?.solana || window.solflare || window.backpack?.solana || window.solana || null); }
function bytesToBase64(bytes: Uint8Array) { let binary = ''; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); }

type PriceResponse = { price?: number; source?: string; error?: string };
type WhaleAlert = { label: string; signature: string; type: string; direction: string; solAmount: number; estimatedUsd: number | null; tokenTransfers: number; timestamp: number | null; description: string };
type TrendingResponse = { coins?: TrendingCoin[]; error?: string };
type DashboardView = 'Overview' | 'Markets' | 'Alerts' | 'Tools' | 'Community';
const dashboardViews: { id: DashboardView; icon: string }[] = [
  { id: 'Overview', icon: '◫' },
  { id: 'Markets', icon: '⇄' },
  { id: 'Alerts', icon: '◉' },
  { id: 'Tools', icon: '⬡' },
  { id: 'Community', icon: '◌' },
];
const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const money = (n: number) => n ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 5 : 2 }) : '—';

export default function Home() {
  const [solPrice, setSolPrice] = useState(0);
  const [priceSource, setPriceSource] = useState('Connecting');
  const [lastUpdated, setLastUpdated] = useState('Waiting for data');
  const [refreshing, setRefreshing] = useState(false);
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
  const [quote, setQuote] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [swapAmount, setSwapAmount] = useState('1');
  const [walletAddress, setWalletAddress] = useState('');
  const [walletError, setWalletError] = useState('');
  const [swapStatus, setSwapStatus] = useState('');
  const [whales, setWhales] = useState<WhaleAlert[]>([]);
  const [whaleMessage, setWhaleMessage] = useState('Configure Helius and watched wallets to enable alerts.');
  const [whaleThreshold, setWhaleThreshold] = useState(10000);
  const [trending, setTrending] = useState<TrendingCoin[]>([]);
  const [trendingMessage, setTrendingMessage] = useState('Loading trending markets…');
  const [trendingRefreshing, setTrendingRefreshing] = useState(false);

  async function refreshPrices() {
    setRefreshing(true);
    try {
      const r = await fetch('/api/price', { cache: 'no-store' });
      const data: PriceResponse = await r.json();
      if (!r.ok || !data.price) throw new Error(data.error || 'Price feed unavailable');
      setSolPrice(data.price);
      setPriceSource(data.source || 'Live feed');
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (e) {
      setPriceSource('Unavailable');
      setLastUpdated(e instanceof Error ? e.message : 'Could not load price');
    } finally { setRefreshing(false); }
  }

  async function refreshWhales() {
    try {
      const r = await fetch('/api/whales', { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Whale feed unavailable');
      setWhales(d.alerts || []); setWhaleMessage(d.message || ''); setWhaleThreshold(d.thresholdUsd || 10000);
    } catch { setWhaleMessage('Unable to load Helius wallet activity.'); }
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
    refreshPrices(); refreshWhales(); refreshTrending();
    const priceTimer = setInterval(refreshPrices, 60000);
    const whaleTimer = setInterval(refreshWhales, 60000);
    const trendingTimer = setInterval(refreshTrending, 300000);
    return () => { clearInterval(priceTimer); clearInterval(whaleTimer); clearInterval(trendingTimer); };
  }, []);

  const priceLabel = solPrice ? money(solPrice) : 'Loading…';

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


  async function connectWallet() {
    setWalletError('');
    try {
      const provider = injectedWallet();
      if (!provider) throw new Error('No compatible Solana wallet detected. Install Phantom or another injected Solana wallet.');
      const response = await provider.connect();
      setWalletAddress(response.publicKey.toString());
    } catch (e) { setWalletError(e instanceof Error ? e.message : 'Wallet connection failed.'); }
  }

  async function disconnectWallet() {
    try { await injectedWallet()?.disconnect?.(); } catch { /* clear local state regardless */ }
    setWalletAddress(''); setSwapStatus('');
  }

  async function executeSwap() {
    if (!walletAddress) { setWalletError('Connect a Solana wallet before swapping.'); return; }
    const provider = injectedWallet();
    if (!provider) { setWalletError('Wallet provider is no longer available. Reconnect your wallet.'); return; }
    setQuoteLoading(true); setSwapStatus('Preparing a fresh Jupiter order…'); setWalletError('');
    try {
      const amount = Math.round(Number(swapAmount) * 1e9);
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter a valid SOL amount with no more than 9 decimal places.');
      const params = new URLSearchParams({ inputMint: SOL, outputMint: USDC, amount: String(amount), taker: walletAddress });
      const orderResponse = await fetch('/api/jupiter?' + params.toString(), { cache: 'no-store' });
      const order = await orderResponse.json();
      if (!orderResponse.ok) throw new Error(order.error || 'Could not create a fresh Jupiter order.');
      if (!order.transaction || !order.requestId) throw new Error('Jupiter did not return a signable order. Check your API key and wallet.');
      if (quote?.outAmount && Number(order.outAmount) < Number(quote.outAmount) * 0.99) {
        throw new Error('The fresh output is more than 1% below the quote on screen. Refresh the quote and review again before signing.');
      }
      const outputUsdc = (Number(order.outAmount) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 4 });
      if (!window.confirm('Review swap: ' + swapAmount + ' SOL for approximately ' + outputUsdc + ' USDC. Your wallet will ask you to approve the transaction. Continue?')) {
        setSwapStatus('Swap cancelled before wallet signing.'); return;
      }
      setSwapStatus('Waiting for wallet signature…');
      const transactionBytes = Uint8Array.from(atob(order.transaction), char => char.charCodeAt(0));
      const transaction = VersionedTransaction.deserialize(transactionBytes);
      const signed = await provider.signTransaction(transaction);
      setSwapStatus('Signed. Sending to Jupiter for execution…');
      const executeResponse = await fetch('/api/jupiter/execute', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signedTransaction: bytesToBase64(signed.serialize()), requestId: order.requestId }),
      });
      const execution = await executeResponse.json();
      if (!executeResponse.ok || execution.status !== 'Success' || !execution.signature) {
        throw new Error(execution.error || execution.message || 'Jupiter did not confirm a successful swap. Check transaction status before retrying.');
      }
      setQuote(order);
      setSwapStatus('Swap confirmed: ' + execution.signature);
    } catch (e) {
      setSwapStatus('');
      setWalletError(e instanceof Error ? e.message : 'Swap failed.');
    } finally { setQuoteLoading(false); }
  }

  async function getQuote(e: React.FormEvent) {
    e.preventDefault(); setQuoteLoading(true); setQuote(null);
    try {
      const amount = Math.round(Number(swapAmount) * 1e9);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a valid SOL amount');
      const r = await fetch(`/api/jupiter?inputMint=${SOL}&outputMint=${USDC}&amount=${amount}`);
      const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Quote unavailable'); setQuote(d);
    } catch (e) { setQuote({ error: e instanceof Error ? e.message : 'Quote failed' }); }
    finally { setQuoteLoading(false); }
  }

  return <main className="shell">
    <aside className="sidebar">
      <a className="brand" href="#top"><span className="brand-mark">S</span><span>sol<span className="brand-light">chrome</span><small>ON-CHAIN MARKET INTELLIGENCE</small></span></a>
      <div className="side-label">WORKSPACE</div>
      {dashboardViews.map(view => <button key={view.id} type="button" title={view.id} aria-current={activeTab === view.id ? 'page' : undefined} onClick={() => navigateTo(view.id)} className={`nav-item ${activeTab === view.id ? 'selected' : ''}`}><span>{view.icon}</span>{view.id}</button>)}
      <div className="sidebar-bottom"><div className="network-dot"/> Solana Mainnet <span className="online">●</span><p>Built for traders who value clarity.</p><span className="version">SOLCHROME · EARLY ACCESS</span></div>
    </aside>
    <section className="main-area" id="top">
      <header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="slash">/</span><strong>{activeTab}</strong></div><div className="top-actions"><button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}><span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span><span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span></button><span className="live-indicator"><i/> LIVE DATA</span><button className="wallet-btn" onClick={walletAddress ? disconnectWallet : connectWallet}>{walletAddress ? "◎ " + walletAddress.slice(0,4) + "…" + walletAddress.slice(-4) + " · Disconnect" : "◎ Connect wallet"}</button>{walletError && <span className="wallet-error" role="alert">{walletError}</span>}</div></header>
      <div className="content">
        {activeTab === 'Overview' && <>
          <section className="hero"><div><div className="eyebrow"><span/> SOLANA MARKET INTELLIGENCE</div><h1>Find the edge.<br/><em>Before the market does.</em></h1><p>Review Solana markets, monitor wallet activity, and use focused workspaces for each task.</p><div className="hero-actions"><button type="button" className="primary-btn" onClick={() => navigateTo('Markets')}>Explore markets <span>↗</span></button><button type="button" className="text-link" onClick={() => navigateTo('Alerts')}>View whale activity →</button></div></div><div className="hero-orbit"><div className="orbit-ring ring-one"/><div className="orbit-ring ring-two"/><div className="orbit-core">◎<small>SOL</small></div><span className="orbit-tag tag-one">DEX DATA</span><span className="orbit-tag tag-two">ON-CHAIN</span><span className="orbit-tag tag-three">LIVE</span></div></section>
          <div className="section-heading"><div><div className="eyebrow">MARKET SNAPSHOT</div><h2>Market overview</h2></div><button className="refresh-btn" onClick={refreshPrices} disabled={refreshing}>{refreshing ? 'Refreshing…' : '↻ Refresh data'}</button></div>
          <section className="stats-grid">
            <article className="stat-card featured"><div className="stat-top"><span>SOL / USD</span><span className="stat-icon">◎</span></div><div className="stat-value">{priceLabel}</div><div className="stat-foot"><span className="positive">● {priceSource}</span><span>{lastUpdated}</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>NETWORK</span><span className="stat-icon">⌘</span></div><div className="stat-value">Solana</div><div className="stat-foot"><span className="positive">● Mainnet</span><span>Chain selected</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>PRICE REFRESH</span><span className="stat-icon">◷</span></div><div className="stat-value">60 sec</div><div className="stat-foot"><span>Automatic polling</span><span>Client interval</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>DATA STATUS</span><span className="stat-icon">⌁</span></div><div className="stat-value small-value">{priceSource === 'Unavailable' ? 'Offline' : priceSource === 'Connecting' ? 'Connecting' : 'Connected'}</div><div className="stat-foot"><span className={priceSource === 'Unavailable' ? 'negative' : 'positive'}>● {priceSource === 'Unavailable' ? 'Check API key' : 'Price feed'}</span><span>Source status</span></div></article>
          </section>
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
          <div className="view-heading"><div className="eyebrow">ON-CHAIN MONITORING</div><h1>Whale alerts</h1><p>Recent large transfers from the Solana wallets configured in your watchlist.</p></div>
          <article className="panel whale-panel" id="whales"><div className="panel-head"><div><div className="eyebrow">WHALE ACTIVITY</div><h2>Large wallet activity</h2><p>Recent large SOL or token transfers from configured watchlists.</p></div><span className="module-letter purple">J</span></div>{whales.length ? <><div className="alert-meta">Showing transfers above {money(whaleThreshold)} estimated value · refreshed every minute</div><div className="alert-list">{whales.slice(0,5).map((w,i)=><div className="alert-row" key={w.signature || i}><span className="alert-avatar">◎</span><span><strong>{w.label} · {w.direction}</strong><small>{w.signature ? `${w.signature.slice(0,8)}…${w.signature.slice(-5)}` : w.type} · {w.timestamp ? new Date(w.timestamp * 1000).toLocaleString() : 'Recent'}</small></span><b>{w.estimatedUsd !== null ? money(w.estimatedUsd) : `${w.solAmount} SOL`}</b></div>)}</div></> : <div className="empty-state compact"><div className="empty-icon">◉</div><strong>No qualifying large SOL transfers</strong><p>{whaleMessage}</p></div>}</article>
        </>}

        {activeTab === 'Tools' && <>
          <div className="view-heading"><div className="eyebrow">TRADING TOOLS</div><h1>Inspect & trade</h1><p>Check token risk or request and review a Jupiter swap quote.</p></div>
          <section className="two-col tools-grid">
            <article className="panel" id="safety"><div className="panel-head"><div><div className="eyebrow">TOKEN SAFETY</div><h2>RugCheck lookup</h2><p>Inspect a Solana token mint before interacting.</p></div><span className="tool-icon">⬡</span></div><form className="inline-form" onSubmit={checkRisk}><input value={mint} onChange={e=>setMint(e.target.value)} placeholder="Paste token mint address" required/><button disabled={riskLoading}>{riskLoading ? 'Checking…' : 'Check token'}</button></form>{riskError && <p className="error-text">{riskError}</p>}{risk && <RiskReport report={risk} />}<p className="fine-print">Risk indicators are informational, not a guarantee that a token is safe.</p></article>
            <article className="panel" id="swap">
              <div className="panel-head"><div><div className="eyebrow">JUPITER SWAP API V2</div><h2>Swap SOL to USDC</h2><p>Get a quote, review the fresh order and approve it in your wallet.</p></div><span className="tool-icon">↗</span></div>
              <form className="swap-form" onSubmit={getQuote}>
                <label>YOU PAY <span>SOL</span></label><input type="number" min="0.000000001" step="0.000000001" value={swapAmount} onChange={e=>setSwapAmount(e.target.value)} required/>
                <div className="swap-arrow">↓</div><div className="receive-box"><span>YOU RECEIVE</span><strong>USDC</strong></div>
                <button className="full-btn" disabled={quoteLoading}>{quoteLoading ? 'Getting quote…' : 'Get Jupiter quote'}</button>
              </form>
              {quote && <div className="quote-result">{quote.error ? <span className="error-text">{quote.error}</span> : <>Indicative output: <strong>{(Number(quote.outAmount)/1e6).toLocaleString('en-US',{maximumFractionDigits:4})} USDC</strong><small>Router: {quote.router || 'Jupiter'} · Price impact: {quote.priceImpactPct ? (Number(quote.priceImpactPct)*100).toFixed(3)+'%' : 'Not reported'}</small><small>Execution requests a fresh order. Nothing is signed until you approve in your connected wallet.</small></>}</div>}
              {walletAddress && quote && !quote.error && <button className="full-btn execute-btn" disabled={quoteLoading} onClick={executeSwap}>{quoteLoading ? 'Processing…' : 'Review & sign swap in wallet'}</button>}
              {swapStatus && <p className="swap-status">{swapStatus.startsWith('Swap confirmed:') ? <a href={'https://solscan.io/tx/' + swapStatus.replace('Swap confirmed: ', '')} target="_blank" rel="noreferrer">{swapStatus} ↗</a> : swapStatus}</p>}
              {walletError && <p className="error-text" role="alert">{walletError}</p>}
              <p className="fine-print">Jupiter executes only after wallet approval. Review the token pair, amount and output in your wallet before signing. Requires JUPITER_API_KEY for execution.</p>
            </article>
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

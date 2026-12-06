'use client';

import { useEffect, useMemo, useState } from 'react';

type PriceResponse = { price?: number; source?: string; error?: string };
type Token = { symbol: string; name: string; mint: string; price: number; change: number };
const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const initialTokens: Token[] = [
  { symbol: 'SOL', name: 'Solana', mint: SOL, price: 0, change: 0 },
  { symbol: 'USDC', name: 'USD Coin', mint: USDC, price: 1, change: 0 },
];
const money = (n: number) => n ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 5 : 2 }) : '—';

export default function Home() {
  const [solPrice, setSolPrice] = useState(0);
  const [priceSource, setPriceSource] = useState('Connecting');
  const [lastUpdated, setLastUpdated] = useState('Waiting for data');
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('Overview');
  const [mint, setMint] = useState('');
  const [risk, setRisk] = useState<any>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState('');
  const [quote, setQuote] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [swapAmount, setSwapAmount] = useState('1');
  const [whales, setWhales] = useState<any[]>([]);
  const [whaleMessage, setWhaleMessage] = useState('Connect Helius and configure watched wallets to see activity.');
  const [tokens, setTokens] = useState(initialTokens);

  async function refreshPrices() {
    setRefreshing(true);
    try {
      const r = await fetch('/api/price', { cache: 'no-store' });
      const data: PriceResponse = await r.json();
      if (!r.ok || !data.price) throw new Error(data.error || 'Price feed unavailable');
      setSolPrice(data.price);
      setPriceSource(data.source || 'Live feed');
      setLastUpdated(new Date().toLocaleTimeString());
      setTokens((old) => old.map((t) => t.symbol === 'SOL' ? { ...t, price: data.price! } : t));
    } catch (e) {
      setPriceSource('Unavailable');
      setLastUpdated(e instanceof Error ? e.message : 'Could not load price');
    } finally { setRefreshing(false); }
  }

  useEffect(() => {
    refreshPrices();
    const timer = setInterval(refreshPrices, 15000);
    fetch('/api/whales').then(r => r.json()).then(d => { setWhales(d.alerts || []); setWhaleMessage(d.message || ''); }).catch(() => setWhaleMessage('Whale feed unavailable.'));
    return () => clearInterval(timer);
  }, []);

  const priceLabel = useMemo(() => solPrice ? money(solPrice) : 'Loading…', [solPrice]);

  async function checkRisk(e: React.FormEvent) {
    e.preventDefault(); setRiskLoading(true); setRisk(null); setRiskError('');
    try { const r = await fetch(`/api/rugcheck?mint=${encodeURIComponent(mint.trim())}`); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Could not check token'); setRisk(d); }
    catch (e) { setRiskError(e instanceof Error ? e.message : 'Request failed'); }
    finally { setRiskLoading(false); }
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
      {['Overview', 'DEX comparison', 'Arbitrage scanner', 'Whale alerts', 'Token safety', 'Swap'].map((item, i) => <button key={item} onClick={() => { setActiveTab(item); document.getElementById(item === 'Token safety' ? 'safety' : item === 'Swap' ? 'swap' : item === 'Whale alerts' ? 'whales' : 'markets')?.scrollIntoView({ behavior: 'smooth' }); }} className={`nav-item ${activeTab === item ? 'selected' : ''}`}><span>{['◫','⇄','⌁','◉','⬡','↗'][i]}</span>{item}{i === 2 && <b className="nav-pill">M</b>}{i === 3 && <b className="nav-pill">J</b>}</button>)}
      <div className="sidebar-bottom"><div className="network-dot"/> Solana Mainnet <span className="online">●</span><p>Built for traders who value clarity.</p><span className="version">SOLCHROME · EARLY ACCESS</span></div>
    </aside>
    <section className="main-area" id="top">
      <header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="slash">/</span><strong>{activeTab}</strong></div><div className="top-actions"><span className="live-indicator"><i/> LIVE DATA</span><button className="wallet-btn" onClick={() => alert('Wallet connection is not enabled in this preview yet.')}>◎ Connect wallet</button></div></header>
      <div className="content">
        <section className="hero"><div><div className="eyebrow"><span/> SOLANA MARKET INTELLIGENCE</div><h1>Find the edge.<br/><em>Before the market does.</em></h1><p>Compare DEX prices, spot potential spreads and follow large wallet activity — all in one clear dashboard.</p><div className="hero-actions"><a className="primary-btn" href="#markets">Explore markets <span>↗</span></a><a className="text-link" href="#whales">View whale activity →</a></div></div><div className="hero-orbit"><div className="orbit-ring ring-one"/><div className="orbit-ring ring-two"/><div className="orbit-core">◎<small>SOL</small></div><span className="orbit-tag tag-one">DEX DATA</span><span className="orbit-tag tag-two">ON-CHAIN</span><span className="orbit-tag tag-three">LIVE</span></div></section>
        <div className="section-heading"><div><div className="eyebrow">MARKET SNAPSHOT</div><h2>Market overview</h2></div><button className="refresh-btn" onClick={refreshPrices} disabled={refreshing}>{refreshing ? 'Refreshing…' : '↻ Refresh data'}</button></div>
        <section className="stats-grid">
          <article className="stat-card featured"><div className="stat-top"><span>SOL / USD</span><span className="stat-icon">◎</span></div><div className="stat-value">{priceLabel}</div><div className="stat-foot"><span className="positive">● {priceSource}</span><span>{lastUpdated}</span></div></article>
          <article className="stat-card"><div className="stat-top"><span>NETWORK</span><span className="stat-icon">⌘</span></div><div className="stat-value">Solana</div><div className="stat-foot"><span className="positive">● Mainnet</span><span>Chain selected</span></div></article>
          <article className="stat-card"><div className="stat-top"><span>PRICE REFRESH</span><span className="stat-icon">◷</span></div><div className="stat-value">15 sec</div><div className="stat-foot"><span>Automatic polling</span><span>Client interval</span></div></article>
          <article className="stat-card"><div className="stat-top"><span>DATA STATUS</span><span className="stat-icon">⌁</span></div><div className="stat-value small-value">{priceSource === 'Unavailable' ? 'Offline' : priceSource === 'Connecting' ? 'Connecting' : 'Connected'}</div><div className="stat-foot"><span className={priceSource === 'Unavailable' ? 'negative' : 'positive'}>● {priceSource === 'Unavailable' ? 'Check API key' : 'Price feed'}</span><span>Source status</span></div></article>
        </section>

        <section id="markets" className="panel market-panel"><div className="panel-head"><div><div className="eyebrow">G · EXCHANGE COMPARISON</div><h2>DEX market watch</h2><p>Compare token prices and understand where liquidity is moving.</p></div><span className="coming-chip">LIVE DEX ROUTING · INTEGRATION NEXT</span></div>
          <div className="market-table"><div className="table-row table-head"><span>ASSET</span><span>PRICE</span><span>VENUE</span><span>STATUS</span></div>
            <div className="table-row"><span className="asset-cell"><b className="coin sol-coin">◎</b><span><strong>Solana</strong><small>SOL</small></span></span><strong>{priceLabel}</strong><span className="venue-cell">Birdeye market feed</span><span className="status-live">● {solPrice ? 'LIVE' : 'WAITING'}</span></div>
            <div className="table-row"><span className="asset-cell"><b className="coin usdc-coin">$</b><span><strong>USD Coin</strong><small>USDC</small></span></span><strong>$1.00</strong><span className="venue-cell">Reference asset</span><span className="status-live">● REFERENCE</span></div>
          </div>
          <div className="notice-line"><span>ⓘ</span> Venue-level quotes are not yet connected. SolChrome will only display an arbitrage spread when comparable executable quotes are available.</div>
        </section>

        <section className="two-col">
          <article className="panel scanner-panel"><div className="panel-head"><div><div className="eyebrow">M · ARBITRAGE SCANNER</div><h2>Spread opportunities</h2><p>Potential buy-low / sell-high routes.</p></div><span className="module-letter">M</span></div><div className="empty-state"><div className="empty-icon">⌁</div><strong>Scanner is being wired to live quotes</strong><p>Reliable arbitrage estimates need executable quotes from both venues, including pool fees, slippage and network costs.</p><span className="muted-chip">NO SIMULATED OPPORTUNITIES</span></div></article>
          <article className="panel whale-panel" id="whales"><div className="panel-head"><div><div className="eyebrow">J · WHALE ALERTS</div><h2>Large wallet activity</h2><p>Recent transactions from configured watchlists.</p></div><span className="module-letter purple">J</span></div>{whales.length ? <div className="alert-list">{whales.slice(0,4).map((w,i)=><div className="alert-row" key={w.signature || i}><span className="alert-avatar">◎</span><span><strong>{w.label || 'Watched wallet'}</strong><small>{w.signature ? `${w.signature.slice(0,8)}…${w.signature.slice(-5)}` : 'Solana transaction'}</small></span><b>{w.amount || 'Transaction'}</b></div>)}</div> : <div className="empty-state compact"><div className="empty-icon">◉</div><strong>No wallet activity loaded</strong><p>{whaleMessage}</p></div>}</article>
        </section>

        <section className="two-col tools-grid">
          <article className="panel" id="safety"><div className="panel-head"><div><div className="eyebrow">TOKEN SAFETY</div><h2>RugCheck lookup</h2><p>Inspect a Solana token mint before interacting.</p></div><span className="tool-icon">⬡</span></div><form className="inline-form" onSubmit={checkRisk}><input value={mint} onChange={e=>setMint(e.target.value)} placeholder="Paste token mint address" required/><button disabled={riskLoading}>{riskLoading ? 'Checking…' : 'Check token'}</button></form>{riskError && <p className="error-text">{riskError}</p>}{risk && <pre className="result-box">{JSON.stringify(risk, null, 2)}</pre>}<p className="fine-print">Risk indicators are informational, not a guarantee that a token is safe.</p></article>
          <article className="panel" id="swap"><div className="panel-head"><div><div className="eyebrow">JUPITER SWAP</div><h2>Swap preview</h2><p>Request a route quote before signing in your wallet.</p></div><span className="tool-icon">↗</span></div><form className="swap-form" onSubmit={getQuote}><label>YOU PAY <span>SOL</span></label><input type="number" min="0.000000001" step="any" value={swapAmount} onChange={e=>setSwapAmount(e.target.value)} required/><div className="swap-arrow">↓</div><div className="receive-box"><span>YOU RECEIVE</span><strong>USDC</strong></div><button className="full-btn" disabled={quoteLoading}>{quoteLoading ? 'Getting quote…' : 'Get Jupiter quote'}</button></form>{quote && <div className="quote-result">{quote.error ? <span className="error-text">{quote.error}</span> : <>Estimated output: <strong>{(Number(quote.outAmount)/1e6).toLocaleString('en-US',{maximumFractionDigits:4})} USDC</strong><small>Quote only — no transaction has been signed or sent.</small></>}</div>}<p className="fine-print">Wallet signing and transaction submission are not enabled in this build.</p></article>
        </section>
        <footer><span>◎ SOLCHROME</span><span>Find Arbitrage. Follow Whales. Trade Smarter.</span><span>Early access · Solana Mainnet</span></footer>
      </div>
    </section>
  </main>;
}

type SwapBoxProps = { amount: string; onAmountChange: (value: string) => void; onQuote: (event: React.FormEvent<HTMLFormElement>) => void; quoteLoading: boolean; quote?: { outAmount?: string; error?: string; router?: string; priceImpactPct?: string } | null; walletConnected?: boolean; onExecute?: () => void; executing?: boolean };

export default function SwapBox({ amount, onAmountChange, onQuote, quoteLoading, quote, walletConnected = false, onExecute, executing = false }: SwapBoxProps) {
  return <article className="panel" id="swap">
    <div className="panel-head"><div><div className="eyebrow">JUPITER SWAP API V2</div><h2>Swap SOL to USDC</h2><p>Get a quote and review the route before wallet approval.</p></div><span className="tool-icon">↗</span></div>
    <form className="swap-form" onSubmit={onQuote}>
      <label>YOU PAY <span>SOL</span></label><input type="number" min="0.000000001" step="0.000000001" value={amount} onChange={e => onAmountChange(e.target.value)} required/>
      <div className="swap-arrow">↓</div><div className="receive-box"><span>YOU RECEIVE</span><strong>USDC</strong></div>
      <button className="full-btn" disabled={quoteLoading}>{quoteLoading ? 'Getting quote…' : 'Get Jupiter quote'}</button>
    </form>
    {quote && <div className="quote-result">{quote.error ? <span className="error-text">{quote.error}</span> : <>Indicative output: <strong>{(Number(quote.outAmount || 0) / 1e6).toLocaleString('en-US',{maximumFractionDigits:4})} USDC</strong><small>Router: {quote.router || 'Jupiter'} · Price impact: {quote.priceImpactPct ? (Number(quote.priceImpactPct)*100).toFixed(3)+'%' : 'Not reported'}</small></>}</div>}
    {walletConnected && quote && !quote.error && <button className="full-btn execute-btn" disabled={executing} onClick={onExecute}>{executing ? 'Processing…' : 'Review & sign swap in wallet'}</button>}
  </article>;
}

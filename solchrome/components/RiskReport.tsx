type RiskReportProps = { report: any };

export default function RiskReport({ report }: RiskReportProps) {
  const risks = Array.isArray(report?.risks) ? report.risks : [];
  const token = report?.token || {};
  const score = report?.score_normalised ?? report?.score;
  const holders = Array.isArray(report?.topHolders) ? report.topHolders : [];
  const liquidity = Number(report?.totalMarketLiquidity ?? report?.markets?.reduce?.((sum: number, market: any) => sum + Number(market?.lp?.lpLockedUSD || market?.liquidity || 0), 0) ?? 0);
  return <div className="risk-report">
    <div className="risk-summary"><div><small>RUGCHECK SCORE</small><strong>{score === undefined ? 'Not provided' : String(score)}</strong></div><div><small>MARKET LIQUIDITY</small><strong>{liquidity > 0 ? `$${liquidity.toLocaleString('en-US',{maximumFractionDigits:0})}` : 'Not provided'}</strong></div><div><small>RISK FLAGS</small><strong>{risks.length}</strong></div></div>
    <div className="authority-grid"><span>Mint authority <b>{token.mintAuthority ? 'Enabled / present' : 'Not reported'}</b></span><span>Freeze authority <b>{token.freezeAuthority ? 'Enabled / present' : 'Not reported'}</b></span><span>Top holders parsed <b>{holders.length || 'Not provided'}</b></span></div>
    {risks.length ? <div className="risk-list">{risks.slice(0,8).map((risk: any, index: number) => <div className="risk-row" key={risk.name || index}><span className={`risk-level ${String(risk.level || '').toLowerCase()}`}>{risk.level || 'FLAG'}</span><span><b>{risk.name || 'Risk indicator'}</b><small>{risk.description || risk.value || 'Review this indicator in the original report.'}</small></span></div>)}</div> : <p className="fine-print">No risk flags were returned in the parsed report. This does not prove the token is safe.</p>}
    <a className="risk-source" href={`https://rugcheck.xyz/tokens/${report?.mint || token?.mint || ''}`} target="_blank" rel="noreferrer">Open full RugCheck report ↗</a>
  </div>;
}

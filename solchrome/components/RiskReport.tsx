import { compactUsd } from '@/lib/format';
import type { ScanReport } from '@/lib/scan';

export default function RiskReport({ report }: { report: ScanReport }) {
  const risks = report.risks || [];
  const holders = report.topHolders || [];
  const chainOnly = report.source === 'On-chain only';
  const authority = (value: string | null | undefined) => value === null ? 'Revoked' : value ? 'Active' : 'Not reported';
  const topTen = holders.slice(0, 10).reduce((sum, holder) => sum + (holder.pct || 0), 0);
  const score = report.score_normalised ?? report.score;
  return <div style={{ marginTop: 14 }}>
    <p><span className={'tag' + (chainOnly ? ' warn' : ' good')}>Source: {report.source}</span></p>
    {chainOnly && <p className="warn">RugCheck did not answer, so there is no risk score or liquidity check. This shows only what the chain records.</p>}
    <div className="stats" style={{ marginTop: 10 }}>
      <div className="stat">Mint authority<strong>{authority(report.token?.mintAuthority)}</strong></div>
      <div className="stat">Freeze authority<strong>{authority(report.token?.freezeAuthority)}</strong></div>
      <div className="stat">Top 10 accounts hold<strong>{holders.length ? topTen.toFixed(1) + '%' : 'Not reported'}</strong></div>
      {!chainOnly && <div className="stat">RugCheck score (higher is riskier)<strong>{score ?? 'Not reported'}</strong></div>}
      {!chainOnly && <div className="stat">Market liquidity<strong>{compactUsd(report.totalMarketLiquidity)}</strong></div>}
    </div>
    {risks.length ? <ul style={{ marginTop: 12 }}>{risks.slice(0, 8).map((risk, index) => <li key={index}><b className="warn">{risk.name || 'Risk indicator'}</b> <span className="muted">{risk.description || risk.value}</span></li>)}</ul>
      : <p className="muted">{chainOnly ? 'No authority warnings. Other risks were not checked.' : 'No risk flags returned. That does not prove the token is safe.'}</p>}
    {!chainOnly && <a href={'https://rugcheck.xyz/tokens/' + report.mint} target="_blank" rel="noreferrer">Full RugCheck report ↗</a>}
  </div>;
}

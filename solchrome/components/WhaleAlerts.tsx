type WhaleAlert = { label: string; signature: string; type: string; direction: string; solAmount: number; estimatedUsd: number | null; timestamp: number | null };
type WhaleAlertsProps = { alerts: WhaleAlert[]; message: string; thresholdUsd: number };

const usd = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export default function WhaleAlerts({ alerts, message, thresholdUsd }: WhaleAlertsProps) {
  return <article className="panel whale-panel" id="whales"><div className="panel-head"><div><div className="eyebrow">J · WHALE ALERTS</div><h2>Large wallet activity</h2><p>Recent large SOL or token transfers from configured watchlists.</p></div><span className="module-letter purple">J</span></div>
    {alerts.length ? <><div className="alert-meta">Showing transfers above {usd(thresholdUsd)} estimated transfer value · refreshed every minute</div><div className="alert-list">{alerts.slice(0,5).map((alert,index) => <div className="alert-row" key={alert.signature || index}><span className="alert-avatar">◎</span><span><strong>{alert.label} · {alert.direction}</strong><small>{alert.signature ? alert.signature.slice(0,8)+'…'+alert.signature.slice(-5) : alert.type} · {alert.timestamp ? new Date(alert.timestamp*1000).toLocaleString() : 'Recent'}</small></span><b>{alert.estimatedUsd !== null ? usd(alert.estimatedUsd) : alert.solAmount + ' SOL'}</b></div>)}</div></> : <div className="empty-state compact"><div className="empty-icon">◉</div><strong>No qualifying large SOL transfers</strong><p>{message}</p></div>}
  </article>;
}

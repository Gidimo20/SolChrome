type PriceCardProps = { label: string; value: string; detail?: string; icon?: string; highlight?: boolean; status?: string };

export default function PriceCard({ label, value, detail, icon = '◎', highlight = false, status }: PriceCardProps) {
  return <article className={`stat-card ${highlight ? 'featured' : ''}`}>
    <div className="stat-top"><span>{label}</span><span className="stat-icon">{icon}</span></div>
    <div className="stat-value">{value}</div>
    <div className="stat-foot"><span>{status || 'Market reference'}</span><span>{detail || ''}</span></div>
  </article>;
}

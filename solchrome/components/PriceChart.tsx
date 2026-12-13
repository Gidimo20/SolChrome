'use client';
import { useMemo, useState } from 'react';
import { usePolling } from '@/hooks/usePolling';
import { percent, usd } from '@/lib/format';

type Point = { time: number; price: number };
const ranges = [['1', '24h'], ['7', '7d'], ['30', '30d']];

export default function PriceChart({ coinId, title }: { coinId: string; title: string }) {
  const [days, setDays] = useState('1');
  const [points, setPoints] = useState<Point[]>([]);
  const [error, setError] = useState('');
  const [hover, setHover] = useState<number | null>(null);

  usePolling(async current => {
    try {
      const response = await fetch('/api/chart?' + new URLSearchParams({ coinId, days }));
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (!current()) return;
      setPoints(data.points); setError('');
    } catch (cause) { if (!current()) return; setPoints([]); setError(cause instanceof Error ? cause.message : 'Chart unavailable.'); }
  }, 300_000, coinId + days);

  const chart = useMemo(() => {
    if (points.length < 2) return null;
    const values = points.map(point => point.price);
    const min = Math.min(...values), max = Math.max(...values), spread = max - min || max * 0.001 || 1;
    const path = points.map((point, index) => (index ? 'L' : 'M') + (index / (points.length - 1) * 1000).toFixed(1) + ',' + (190 - (point.price - min) / spread * 180).toFixed(1)).join('');
    return { path, min, max, change: (values[values.length - 1] / values[0] - 1) * 100 };
  }, [points]);

  const index = Math.min(hover ?? points.length - 1, points.length - 1);
  const shown = points[index];
  const stamp = (time: number) => new Date(time * 1000).toLocaleString(undefined, days === '1' ? { hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric' });

  return <section className="panel">
    <div className="panel-head">
      <div><h2>{title}</h2>
        {shown && chart && <div className="row"><span className="price-big">{usd(shown.price)}</span>
          <span className={chart.change >= 0 ? 'up' : 'down'}>{hover === null ? percent(chart.change) + ' over period' : new Date(shown.time * 1000).toLocaleString()}</span></div>}
      </div>
      <div className="row">{ranges.map(([value, label]) => <button type="button" key={value} className={'btn sm' + (days === value ? ' active' : '')} aria-pressed={days === value} onClick={() => { setDays(value); setHover(null); }}>{label}</button>)}</div>
    </div>
    {chart ? <>
      <svg className="chart" viewBox="0 0 1000 200" preserveAspectRatio="none" role="img" aria-label={title + ', low ' + usd(chart.min) + ', high ' + usd(chart.max)}
        onPointerLeave={() => setHover(null)}
        onPointerMove={event => { const box = event.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(points.length - 1, Math.round((event.clientX - box.left) / box.width * (points.length - 1))))); }}>
        <path d={chart.path + 'L1000,200L0,200Z'} fill="var(--accent)" opacity=".12" />
        <path d={chart.path} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {hover !== null && <line x1={index / (points.length - 1) * 1000} x2={index / (points.length - 1) * 1000} y1="0" y2="200" stroke="var(--muted)" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="chart-axis"><span>{stamp(points[0].time)}</span><span>Low {usd(chart.min)} · High {usd(chart.max)}</span><span>{stamp(points[points.length - 1].time)}</span></div>
    </> : <div className="empty">{error || 'Loading price history…'}</div>}
  </section>;
}

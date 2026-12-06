'use client';

import { useEffect, useMemo, useState } from 'react';

type Point = { time: number; price: number };
type ChartData = { source?: string; points?: Point[]; error?: string };
const usd = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: value < 1 ? 5 : 2 });

export default function SolChart() {
  const [data, setData] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch('/api/chart', { cache: 'no-store' });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || 'Chart unavailable.');
        if (!cancelled) { setData(json); setError(''); }
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : 'Chart unavailable.'); }
      finally { if (!cancelled) setLoading(false); }
    }
    load();
    const timer = setInterval(load, 300000);
    return () => { cancelled = true; clearInterval(timer); };
  }, []);

  const chart = useMemo(() => {
    const points = data?.points || [];
    if (points.length < 2) return null;
    const values = points.map(p => p.price);
    const min = Math.min(...values), max = Math.max(...values);
    const spread = max - min || max * 0.001 || 1;
    const coords = points.map((p, i) => ({ x: 8 + (i / (points.length - 1)) * 584, y: 142 - ((p.price - min) / spread) * 124 }));
    return { path: coords.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' '), min, max, last: values[values.length - 1], first: values[0], change: ((values[values.length - 1] - values[0]) / values[0]) * 100 };
  }, [data]);

  return <section className="panel chart-panel">
    <div className="panel-head"><div><div className="eyebrow">SOL / USD · 24 HOURS</div><h2>Price action</h2><p>Hourly reference-price history, not a candlestick or executable quote feed.</p></div><span className="chart-source">{loading ? 'LOADING' : data?.source || 'UNAVAILABLE'}</span></div>
    {chart ? <><div className="chart-summary"><strong>{usd(chart.last)}</strong><span className={chart.change >= 0 ? 'positive' : 'negative'}>{chart.change >= 0 ? '+' : ''}{chart.change.toFixed(2)}% · 24h</span></div><svg className="price-chart" viewBox="0 0 600 160" role="img" aria-label="SOL price chart over the last 24 hours"><defs><linearGradient id="solChartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#a8f36a" stopOpacity=".22"/><stop offset="100%" stopColor="#a8f36a" stopOpacity="0"/></linearGradient></defs><path d={chart.path + ' L 592,152 L 8,152 Z'} fill="url(#solChartFill)"/><path d={chart.path} fill="none" stroke="#a8f36a" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/><line x1="8" y1="152" x2="592" y2="152" stroke="#27332d" strokeWidth="1"/></svg><div className="chart-axis"><span>{usd(chart.min)} low</span><span>{usd(chart.max)} high</span></div></> : <div className="spread-empty">{error || (loading ? 'Loading hourly price history…' : 'Not enough chart data returned.')}</div>}
  </section>;
}

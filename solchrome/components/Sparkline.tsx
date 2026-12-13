// A shape, not a chart to read values from, so the number beside it carries the meaning.
export default function Sparkline({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) return <span className="muted">—</span>;
  const min = Math.min(...values), span = Math.max(...values) - min || 1;
  return <svg className="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
    <polyline points={values.map((value, index) => (index / (values.length - 1) * 100).toFixed(1) + ',' + (26 - (value - min) / span * 24).toFixed(1)).join(' ')}
      fill="none" stroke={up ? 'var(--accent)' : 'var(--down)'} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>;
}

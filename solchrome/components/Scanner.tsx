'use client';
import { useCallback, useEffect, useState } from 'react';
import RiskReport from './RiskReport';
import type { ScanReport } from '@/lib/scan';

export default function Scanner({ mint }: { mint?: string }) {
  const [input, setInput] = useState('');
  const [report, setReport] = useState<ScanReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const scan = useCallback(async (value: string) => {
    setLoading(true); setReport(null); setError('');
    try {
      const response = await fetch('/api/rugcheck?mint=' + encodeURIComponent(value.trim()));
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not check this token.');
      setReport(data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Scan failed.'); }
    setLoading(false);
  }, []);

  useEffect(() => { if (mint) scan(mint); }, [mint, scan]);

  return <section className="panel">
    <div className="panel-head"><div><h2>{mint ? 'Token safety' : 'Scan a token'}</h2><p>Risk signals from RugCheck, or plain on-chain facts if RugCheck cannot answer.</p></div></div>
    {!mint && <form className="row" onSubmit={event => { event.preventDefault(); scan(input); }}>
      <input style={{ flex: 1 }} aria-label="Token mint address" value={input} onChange={event => setInput(event.target.value)} placeholder="Paste a token mint address" required />
      <button className="btn primary" disabled={loading}>{loading ? 'Checking…' : 'Scan'}</button>
    </form>}
    {loading && <div className="empty">Checking the token. This can take up to 30 seconds.</div>}
    {error && <p className="error">{error} {mint && <button type="button" className="btn sm" onClick={() => scan(mint)}>Try again</button>}</p>}
    {report && <RiskReport report={report} />}
    <p className="note">No report can guarantee a token is safe.</p>
  </section>;
}

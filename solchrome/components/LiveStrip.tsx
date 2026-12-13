'use client';
import Link from 'next/link';
import { useState } from 'react';
import { usePolling } from '@/hooks/usePolling';
import { compactUsd, percent, usd } from '@/lib/format';

const SOL = 'So11111111111111111111111111111111111111112';
type Live = { price?: number; gap?: number; whale?: { direction: string; tokenSymbol: string; totalUsd: number; tokenAddress: string } | null };

// Each figure loads on its own, so one provider being down never blanks the page.
export default function LiveStrip() {
  const [live, setLive] = useState<Live>({});
  usePolling(async () => {
    const read = async (url: string) => { try { const response = await fetch(url); return response.ok ? await response.json() : null; } catch { return null; } };
    await Promise.all([
      read('/api/price').then(data => data && setLive(current => ({ ...current, price: data.price }))),
      read('/api/markets?mint=' + SOL).then(data => data?.spread && setLive(current => ({ ...current, gap: data.spread.grossSpreadPct }))),
      read('/api/whales').then(data => setLive(current => ({ ...current, whale: data?.alerts ? data.alerts.find((alert: { twoWay: boolean }) => !alert.twoWay) || null : undefined }))),
    ]);
  }, 60_000);

  return <div className="stats" aria-label="Live market figures">
    <div className="stat">SOL price<strong>{usd(live.price)}</strong></div>
    <div className="stat">SOL gap between DEX pools<strong>{percent(live.gap, 3)}</strong></div>
    <div className="stat">Largest recent whale activity<strong>{live.whale ? <Link href={'/token/' + live.whale.tokenAddress}>{(live.whale.direction === 'BUY' ? 'Bought ' : 'Sold ') + compactUsd(live.whale.totalUsd) + ' ' + live.whale.tokenSymbol}</Link> : live.whale === null ? 'None right now' : '—'}</strong></div>
  </div>;
}

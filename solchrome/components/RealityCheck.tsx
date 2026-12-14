'use client';
import { useState } from 'react';
import { usePolling } from '@/hooks/usePolling';
import { money } from '@/lib/format';

type Board = {
  configured: boolean; windowHours?: number; checks?: number; tokens?: number; profitable?: number;
  medianGapUsd?: number | null; medianNetUsd?: number | null;
};

export default function RealityCheck() {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState('');

  usePolling(async current => {
    try {
      const response = await fetch('/api/reality-check', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The scoreboard cannot be read right now.');
      if (!current()) return;
      setBoard(data);
      setError('');
    } catch (cause) {
      if (!current()) return;
      setBoard(null);
      setError(cause instanceof Error ? cause.message : 'The scoreboard cannot be read right now.');
    }
  }, 60_000);

  const dollars = (value: number | null | undefined) => value === null || value === undefined ? '—' : money(value);

  return <section className="panel">
    <div className="panel-head">
      <div><h2>Reality check</h2><p>CoinGecko pools show a price gap. Could a real route keep any of it?</p></div>
      <span className="tag">Gaps by CoinGecko</span>
    </div>
    {error ? <p className="error">{error}</p>
      : !board ? <div className="empty">Loading the scoreboard…</div>
      : !board.configured ? <div className="empty">The scoreboard is not switched on for this site yet.</div>
      : !board.checks ? <div className="empty">No gaps checked in the last {board.windowHours} hours. Run the radar below to check some.</div>
      : <>
        <div className="stats">
          <div className="stat"><span>Gaps checked</span><strong>{board.checks}</strong><small>{board.tokens} {board.tokens === 1 ? 'token' : 'tokens'}</small></div>
          <div className="stat"><span>Still profitable after costs</span><strong>{board.profitable}</strong><small>of {board.checks}</small></div>
          <div className="stat"><span>Typical gap on screen</span><strong>{dollars(board.medianGapUsd)}</strong><small>median, on $1,000</small></div>
          <div className="stat"><span>Typical result</span><strong className={(board.medianNetUsd ?? 0) > 0 ? 'up' : 'down'}>{dollars(board.medianNetUsd)}</strong><small>median, on $1,000</small></div>
        </div>
        <p className="note">Last {board.windowHours} hours. Each check takes the widest gap between CoinGecko’s pool prices for a token, then the best $1,000 route from Jupiter quotes after pool fees, price impact and network fees. The route need not use the same two pools. A token counts once every five minutes, and only when someone’s page asks for it. These are quotes, not completed trades.</p>
      </>}
  </section>;
}

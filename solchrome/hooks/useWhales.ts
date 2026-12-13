'use client';
import { useState } from 'react';
import { usePolling } from './usePolling';
import type { WhaleActivity } from '@/lib/whales';

// Null while loading, and again if the feed fails, so a failure never reads as "no trades".
export function useWhales() {
  const [whales, setWhales] = useState<WhaleActivity[] | null>(null);
  const [failed, setFailed] = useState(false);
  usePolling(async () => {
    try {
      const response = await fetch('/api/whales', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || (!data.alerts?.length && data.message)) throw new Error();
      setWhales((data.alerts as WhaleActivity[]).filter(trade => !trade.twoWay).sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || '')));
      setFailed(false);
    } catch { setWhales(null); setFailed(true); }
  }, 60_000);
  return { whales, failed };
}

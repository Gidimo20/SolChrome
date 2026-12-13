'use client';
import { useState } from 'react';
import { usePolling } from './usePolling';
import type { TopToken } from '@/lib/tokens';

export function useOverview() {
  const [tokens, setTokens] = useState<TopToken[] | null>(null);
  const [error, setError] = useState('');
  usePolling(async () => {
    try {
      const response = await fetch('/api/overview');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setTokens(data.tokens); setError('');
    } catch (cause) { setTokens(null); setError(cause instanceof Error ? cause.message : 'Top tokens are unavailable right now.'); }
  }, 120_000);
  return { tokens, error };
}

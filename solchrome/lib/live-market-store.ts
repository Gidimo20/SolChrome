'use client';

export type LiveSolMarket = {
  price: number;
  change24h: number;
  volume24h: number;
  marketCap: number;
  sparkline: number[];
  sourceUpdatedAt: string;
  emittedAt: string;
  source: 'CoinGecko';
  live: boolean;
};
let snapshot: LiveSolMarket | null = null;
let listeners = new Set<() => void>();
let source: EventSource | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let consumers = 0;
const serverSnapshot = () => snapshot;
export function getLiveSolSnapshot() { return snapshot; }
export function subscribeLiveSol(listener: () => void) {
  listeners.add(listener);
  consumers += 1;
  if (consumers === 1) connect();
  return () => {
    listeners.delete(listener);
    consumers = Math.max(0, consumers - 1);
    if (!consumers) {
      source?.close();
      source = null;
      if (reconnectTimer) clearTimeout(reconnectTimer);
    }
  };
}
export function getLiveSolServerSnapshot() { return serverSnapshot(); }
function publish(next: LiveSolMarket) {
  if (!Number.isFinite(next.price) || next.price <= 0) return;
  snapshot = next;
  listeners.forEach(listener => listener());
}
function connect() {
  if (source || typeof window === 'undefined') return;
  source = new EventSource('/api/coingecko/stream');
  source.onmessage = event => {
    try { publish(JSON.parse(event.data) as LiveSolMarket); } catch { /* ignore malformed ticks; retain last good price */ }
  };
  source.onerror = () => {
    source?.close();
    source = null;
    if (consumers && !reconnectTimer) reconnectTimer = setTimeout(() => { reconnectTimer = null; connect(); }, 2500);
  };
}
export function formatUsd(value: number, digits = 2) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: digits }).format(value);
}

export function refreshLiveSol() {
  source?.close();
  source = null;
  connect();
}

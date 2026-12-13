import { NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { logError } from '@/lib/logger';
import { topTokens, type MarketRow } from '@/lib/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function cg<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(coinGeckoUrl(path), { headers: coinGeckoHeaders(), signal: AbortSignal.timeout(15000), ...options });
  if (!response.ok) throw new Error('CoinGecko returned HTTP ' + response.status);
  return response.json() as Promise<T>;
}

// The Solana address of each coin whose home is Solana, which CoinGecko lists first. A token that is
// only bridged here trades mostly elsewhere, so its volume says little about Solana. The list is too large for the shared
// fetch cache and rarely changes, so each server keeps its own copy for an hour.
let mints: { at: number; byId: Map<string, string> } | null = null;
async function mintList() {
  if (mints && Date.now() - mints.at < 3_600_000) return mints.byId;
  try {
    const list = await cg<Array<{ id?: string; platforms?: Record<string, string> }>>('/coins/list?include_platform=true', { cache: 'no-store' });
    const byId = new Map(list.flatMap(coin => coin.id && coin.platforms?.solana && Object.keys(coin.platforms)[0] === 'solana' ? [[coin.id, coin.platforms.solana.trim()] as const] : []));
    mints = { at: Date.now(), byId };
    return byId;
  } catch (error) {
    // Addresses do not change, so an older list is still right.
    if (mints) { logError('overview-mints', error); return mints.byId; }
    throw error;
  }
}

export async function GET() {
  try {
    const [rows, byId] = await Promise.all([
      cg<MarketRow[]>('/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=150&page=1&sparkline=true&price_change_percentage=24h', { next: { revalidate: 60 } }),
      mintList(),
    ]);
    const tokens = topTokens(rows, id => byId.get(id));
    if (!tokens.length) throw new Error('No usable market rows.');
    return NextResponse.json({ tokens, fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' } });
  } catch (error) {
    logError('overview', error);
    return NextResponse.json({ error: 'Top tokens are unavailable right now.' }, { status: 502 });
  }
}

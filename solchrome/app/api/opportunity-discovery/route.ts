import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const revalidate = 300;

type Token = {
  id?: string;
  attributes?: { address?: string; name?: string; symbol?: string; coingecko_coin_id?: string | null };
};
type Pool = {
  relationships?: { base_token?: { data?: { id?: string } }; quote_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
  attributes?: { name?: string; address?: string; reserve_in_usd?: string | null; volume_usd?: { h24?: string | null } };
};
type Payload = { data?: Pool[]; included?: Token[] };
const number = (value: unknown) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
const stableSymbols = new Set(['USDC', 'USDT', 'USDG', 'USDS', 'USDE', 'DAI', 'USDC.E', 'UXD']);

export async function GET(request: NextRequest) {
  const requestedLiquidity = Number(request.nextUrl.searchParams.get('minLiquidityUsd') || 25000);
  const requestedVolume = Number(request.nextUrl.searchParams.get('minVolume24hUsd') || 10000);
  const minimumLiquidityUsd = Number.isFinite(requestedLiquidity) ? Math.min(1000000000, Math.max(0, requestedLiquidity)) : 25000;
  const minimumVolume24hUsd = Number.isFinite(requestedVolume) ? Math.min(1000000000, Math.max(0, requestedVolume)) : 10000;
  try {
    const params = new URLSearchParams({ include: 'base_token,quote_token,dex', page: '1' });
    const response = await fetch(
      coinGeckoUrl('/onchain/networks/solana/trending_pools?' + params.toString()),
      { headers: coinGeckoHeaders(), next: { revalidate: 300 }, signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) {
      const error = new Error(response.status === 429 ? 'CoinGecko rate limit reached during token discovery.' : 'CoinGecko trending Solana pools are unavailable.') as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    const payload = await response.json() as Payload;
    const included = new Map<string, Token>((payload.included || []).map(token => [token.id || '', token]));
    const candidates = new Map<string, {
      mint: string; name: string; symbol: string; coinId: string; liquidityUsd: number;
      volume24hUsd: number; poolName: string; dex: string;
    }>();

    for (const pool of payload.data || []) {
      const attrs = pool.attributes || {};
      const liquidityUsd = number(attrs.reserve_in_usd);
      const volume24hUsd = number(attrs.volume_usd?.h24);
      if (liquidityUsd < minimumLiquidityUsd || volume24hUsd < minimumVolume24hUsd) continue;
      const base = included.get(pool.relationships?.base_token?.data?.id || '');
      const quote = included.get(pool.relationships?.quote_token?.data?.id || '');
      for (const token of [base, quote]) {
        const tokenAttrs = token?.attributes;
        const mint = tokenAttrs?.address?.trim() || '';
        const symbol = (tokenAttrs?.symbol || '').toUpperCase();
        const coinId = tokenAttrs?.coingecko_coin_id || '';
        if (!mint || !coinId || !symbol || stableSymbols.has(symbol)) continue;
        try { new PublicKey(mint); } catch { continue; }
        const current = candidates.get(mint);
        if (!current || liquidityUsd > current.liquidityUsd) {
          candidates.set(mint, {
            mint, name: tokenAttrs?.name || symbol, symbol, coinId, liquidityUsd, volume24hUsd,
            poolName: attrs.name || '', dex: (pool.relationships?.dex?.data?.id || '').replace(/^solana_/, ''),
          });
        }
      }
    }
    const assets = [...candidates.values()]
      .sort((a, b) => (b.liquidityUsd * 0.6 + b.volume24hUsd * 0.4) - (a.liquidityUsd * 0.6 + a.volume24hUsd * 0.4))
      .slice(0, 12);
    return NextResponse.json({
      source: 'CoinGecko Onchain trending Solana pools',
      fetchedAt: new Date().toISOString(),
      filters: { minimumLiquidityUsd, minimumVolume24hUsd },
      candidateCount: assets.length,
      assets,
      limitation: 'Discovery is limited to CoinGecko-indexed trending pools and assets with a CoinGecko ID. It is not a complete Solana mint registry or a guarantee of CEX market availability.',
    }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    const message = error instanceof Error ? error.message : 'Automatic Solana token discovery failed.';
    return NextResponse.json({ error: message }, { status: status === 429 ? 503 : 502 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { logError } from '@/lib/logger';
import { isSolanaAddress } from '@/lib/solana';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const mint = request.nextUrl.searchParams.get('mint')?.trim();
  if (!isSolanaAddress(mint)) return NextResponse.json({ error: 'Enter a valid Solana token mint address.' }, { status: 400 });
  try {
    const response = await fetch(coinGeckoUrl('/onchain/networks/solana/tokens/' + mint + '?include=top_pools'), {
      headers: coinGeckoHeaders(), next: { revalidate: 30 }, signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) return NextResponse.json({ error: 'No indexed market was found for this mint.' }, { status: 404 });
    if (!response.ok) throw new Error('CoinGecko token data returned HTTP ' + response.status + '.');
    const payload = await response.json();
    const attr = payload.data?.attributes || {};
    const number = (value: unknown) => value != null && Number.isFinite(Number(value)) ? Number(value) : null;
    const image = typeof attr.image_url === 'string' && attr.image_url.startsWith('https://') ? attr.image_url : null;
    return NextResponse.json({
      mint, name: attr.name || 'Unknown token', symbol: attr.symbol || 'TOKEN', image,
      coingeckoId: attr.coingecko_coin_id || null, priceUsd: number(attr.price_usd),
      volume24hUsd: number(attr.volume_usd?.h24), marketCapUsd: number(attr.market_cap_usd),
      liquidityUsd: number(attr.total_reserve_in_usd),
      change24hPct: number(payload.included?.find((item: any) => item.type === 'pool' && item.relationships?.base_token?.data?.id === 'solana_' + mint)?.attributes?.price_change_percentage?.h24),
    }, { headers: { 'Cache-Control': 'public, s-maxage=30' } });
  } catch (error) {
    logError('token', error, { mint });
    return NextResponse.json({ error: 'Token data is unavailable right now.' }, { status: 502 });
  }
}

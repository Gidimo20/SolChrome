import { NextRequest, NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const coinId = request.nextUrl.searchParams.get('coinId') || 'solana';
  const days = request.nextUrl.searchParams.get('days') || '1';
  if (!/^[a-z0-9-]{1,100}$/i.test(coinId) || !['1', '7', '30'].includes(days)) {
    return NextResponse.json({ error: 'Invalid chart request.' }, { status: 400 });
  }
  try {
    const url = coinGeckoUrl('/coins/' + encodeURIComponent(coinId === 'wrapped-solana' ? 'solana' : coinId) + '/market_chart?vs_currency=usd&days=' + days);
    const response = await fetch(url, { headers: coinGeckoHeaders(), next: { revalidate: 60 }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const json = await response.json();
    const points = (json?.prices || [])
      .map((item: number[]) => ({ time: Math.floor(Number(item[0]) / 1000), price: Number(item[1]) }))
      .filter((item: { time: number; price: number }) => Number.isFinite(item.time) && item.price > 0);
    if (!points.length) throw new Error('No chart points.');
    return NextResponse.json({ source: 'CoinGecko', points }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
  } catch (error) {
    logError('chart', error, { coinId, days });
    return NextResponse.json({ error: 'Price history is unavailable right now.' }, { status: 502 });
  }
}

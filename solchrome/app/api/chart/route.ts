import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const SOL = 'So11111111111111111111111111111111111111112';

export async function GET(request: NextRequest) {
  const mint = new URL(request.url).searchParams.get('mint') || SOL;
  if (mint.length < 32 || mint.length > 44) return NextResponse.json({ error: 'Invalid token mint.' }, { status: 400 });
  try { new PublicKey(mint); } catch { return NextResponse.json({ error: 'Invalid Solana public key.' }, { status: 400 }); }

  const now = Math.floor(Date.now() / 1000);
  const from = now - 24 * 60 * 60;
  const birdeyeKey = process.env.BIRDEYE_API_KEY;
  if (birdeyeKey) {
    try {
      const url = new URL('https://public-api.birdeye.so/defi/history_price');
      url.searchParams.set('address', mint);
      url.searchParams.set('address_type', 'token');
      url.searchParams.set('type', '1H');
      url.searchParams.set('time_from', String(from));
      url.searchParams.set('time_to', String(now));
      const response = await fetch(url, {
        headers: { 'X-API-KEY': birdeyeKey, 'x-chain': 'solana', accept: 'application/json' },
        cache: 'no-store', signal: AbortSignal.timeout(10000),
      });
      if (response.ok) {
        const json = await response.json();
        const points = (json?.data?.items || []).map((item: any) => ({ time: Number(item.unixTime), price: Number(item.value) })).filter((item: any) => Number.isFinite(item.time) && Number.isFinite(item.price) && item.price > 0);
        if (points.length > 1) return NextResponse.json({ mint, source: 'Birdeye', points }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
      }
    } catch { /* use CoinGecko fallback for wrapped SOL */ }
  }

  if (mint !== SOL) return NextResponse.json({ error: 'Birdeye chart history is unavailable. Add BIRDEYE_API_KEY to chart arbitrary Solana tokens.' }, { status: 503 });
  try {
    const key = process.env.COINGECKO_PRO_API_KEY;
    const url = new URL((key ? 'https://pro-api.coingecko.com' : 'https://api.coingecko.com') + '/api/v3/coins/solana/market_chart');
    url.searchParams.set('vs_currency', 'usd');
    url.searchParams.set('days', '1');
    if (key) url.searchParams.set('interval', 'hourly');
    const headers: Record<string, string> = { accept: 'application/json' };
    if (key) headers['x-cg-pro-api-key'] = key;
    const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('CoinGecko chart feed unavailable.');
    const json = await response.json();
    const points = (json?.prices || []).map((item: any) => ({ time: Math.floor(Number(item[0]) / 1000), price: Number(item[1]) })).filter((item: any) => Number.isFinite(item.time) && Number.isFinite(item.price) && item.price > 0);
    return NextResponse.json({ mint, source: 'CoinGecko fallback', points }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
  } catch {
    return NextResponse.json({ error: 'Chart history is unavailable from Birdeye and CoinGecko.' }, { status: 502 });
  }
}

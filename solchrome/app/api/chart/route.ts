import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const SOL = 'So11111111111111111111111111111111111111112';

export async function GET(request: NextRequest) {
  const mint = new URL(request.url).searchParams.get('mint') || SOL;
  if (mint.length < 32 || mint.length > 44) return NextResponse.json({ error: 'Invalid token mint.' }, { status: 400 });
  try { new PublicKey(mint); } catch { return NextResponse.json({ error: 'Invalid Solana public key.' }, { status: 400 }); }

  if (mint !== SOL) return NextResponse.json({ error: 'Chart history is only available for wrapped SOL.' }, { status: 503 });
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
    return NextResponse.json({ mint, source: 'CoinGecko', points }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
  } catch {
    return NextResponse.json({ error: 'Chart history is unavailable from CoinGecko.' }, { status: 502 });
  }
}

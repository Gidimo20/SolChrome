import { NextResponse } from 'next/server';
import { getCoinGeckoSolPrice } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const price = await getCoinGeckoSolPrice();
    return NextResponse.json({ price, source: 'CoinGecko' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Price providers unavailable' }, { status: 503 });
  }
}

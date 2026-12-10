import { NextResponse } from 'next/server';
import { getSolMarketSnapshot } from '@/lib/live-market-server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try { return NextResponse.json({ ...(await getSolMarketSnapshot()), source: 'CoinGecko' }, { headers: { 'Cache-Control': 'no-store' } }); }
  catch { return NextResponse.json({ error: 'No CoinGecko SOL market snapshot is available yet.' }, { status: 503 }); }
}

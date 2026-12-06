import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    providers: {
      birdeye: Boolean(process.env.BIRDEYE_API_KEY),
      coingeckoPro: process.env.COINGECKO_PRO_API_KEY ? 'configured' : 'public',
      helius: Boolean(process.env.HELIUS_API_KEY && process.env.HELIUS_WHALE_WALLETS),
      jupiterExecution: Boolean(process.env.JUPITER_API_KEY),
      dexScreener: 'public',
      rugCheck: 'public',
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}

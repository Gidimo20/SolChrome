import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    providers: {
      coingeckoPro: process.env.COINGECKO_PRO_API_KEY ? 'configured' : 'public',
      helius: Boolean(process.env.HELIUS_API_KEY && process.env.HELIUS_WHALE_WALLETS),
      jupiterExecution: Boolean(process.env.JUPITER_API_KEY),
      dexScreener: 'public',
      rugCheck: 'public',
      sharedChat: process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY ? 'configured' : 'needs setup',
      newsBot: 'CoinGecko and RSS',
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}

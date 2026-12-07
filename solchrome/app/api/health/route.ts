import { NextResponse } from 'next/server';
import { getCoinGeckoConfig } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

export async function GET() {
  const coinGecko = getCoinGeckoConfig();
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    providers: {
      coinGecko: coinGecko.plan,
      helius: Boolean(process.env.HELIUS_API_KEY && process.env.HELIUS_WHALE_WALLETS),
      jupiterExecution: Boolean(process.env.JUPITER_API_KEY),
      dexScreener: 'public',
      rugCheck: 'public',
      sharedChat: process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY ? 'configured' : 'needs setup',
      newsBot: process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? 'configured' : 'needs service key',
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}

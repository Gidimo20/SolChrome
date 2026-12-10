import { NextResponse } from 'next/server';
import { getCoinGeckoConfig } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

async function sharedChatStatus() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return 'needs setup';
  try {
    const response = await fetch(url + '/rest/v1/chat_messages?select=id&limit=0', {
      headers: { apikey: key, Authorization: 'Bearer ' + key },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return 'configured';
    const body = await response.text();
    if (body.includes('PGRST205') || body.includes('42P01')) return 'schema missing';
    if (response.status === 401 || response.status === 403) return 'check credentials';
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export async function GET() {
  const sharedChat = await sharedChatStatus();
  const coinGecko = getCoinGeckoConfig();
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    providers: {
      coinGecko: coinGecko.plan,
      binanceNetworkVerification: Boolean(process.env.BINANCE_API_KEY && process.env.BINANCE_API_SECRET),
      helius: Boolean(process.env.HELIUS_API_KEY),
      jupiterRouteQuotes: process.env.JUPITER_API_KEY ? 'configured' : 'public',
      dexScreener: 'public',
      rugCheck: 'public',
      sharedChat,
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}

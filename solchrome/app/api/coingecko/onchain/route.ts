import { NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TIMEFRAMES = new Set(['second', 'minute', 'hour', 'day']);
const AGGREGATES: Record<string, Set<string>> = {
  second: new Set(['1', '15', '30']),
  minute: new Set(['1', '5', '15']),
  hour: new Set(['1', '4', '12']),
  day: new Set(['1']),
};

async function cg(path: string, revalidate: number) {
  const response = await fetch(coinGeckoUrl(path), {
    headers: coinGeckoHeaders(),
    next: { revalidate },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const detail = response.status === 429 ? 'CoinGecko rate limit reached.' : 'CoinGecko Onchain request failed with HTTP ' + response.status + '.';
    throw new Error(detail);
  }
  return response.json();
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const view = params.get('view') || 'pools';
  try {
    if (view === 'pools') {
      const page = Math.min(10, Math.max(1, Number(params.get('page') || 1)));
      const data = await cg('/onchain/networks/solana/pools?include=base_token,quote_token,dex&page=' + page + '&sort=h24_volume_usd_desc', 30);
      return NextResponse.json({ ...data, network: 'solana', source: 'CoinGecko Onchain top pools', fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } });
    }

    if (view === 'token') {
      const address = params.get('address') || '';
      if (!ADDRESS.test(address)) return NextResponse.json({ error: 'A valid Solana token address is required.' }, { status: 400 });
      const data = await cg('/onchain/networks/solana/tokens/' + encodeURIComponent(address) + '?include=top_pools', 10);
      return NextResponse.json({ ...data, network: 'solana', source: 'CoinGecko Onchain token data', fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20' } });
    }

    const pool = params.get('pool') || '';
    if (!ADDRESS.test(pool)) return NextResponse.json({ error: 'A valid Solana pool address is required.' }, { status: 400 });

    if (view === 'trades') {
      const data = await cg('/onchain/networks/solana/pools/' + encodeURIComponent(pool) + '/trades', 10);
      return NextResponse.json({ ...data, network: 'solana', pool, source: 'CoinGecko Onchain pool trades', fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20' } });
    }

    if (view === 'ohlcv') {
      const timeframe = params.get('timeframe') || 'minute';
      const aggregate = params.get('aggregate') || '1';
      if (!TIMEFRAMES.has(timeframe) || !AGGREGATES[timeframe]?.has(aggregate)) return NextResponse.json({ error: 'Unsupported OHLCV timeframe or aggregate.' }, { status: 400 });
      const limit = Math.min(500, Math.max(10, Number(params.get('limit') || 120)));
      const data = await cg('/onchain/networks/solana/pools/' + encodeURIComponent(pool) + '/ohlcv/' + timeframe + '?aggregate=' + aggregate + '&limit=' + limit + '&currency=usd', timeframe === 'second' ? 10 : 60);
      return NextResponse.json({ ...data, network: 'solana', pool, timeframe, aggregate, source: 'CoinGecko Onchain pool OHLCV', fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=30' } });
    }

    return NextResponse.json({ error: 'Unsupported view. Use pools, token, trades or ohlcv.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'CoinGecko Onchain data unavailable.' }, { status: 502 });
  }
}

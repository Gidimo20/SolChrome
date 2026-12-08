import { NextResponse } from 'next/server';
import { getCoinGeckoTrending } from '@/lib/coingecko';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const forceRefresh = new URL(request.url).searchParams.get('refresh') === '1';
  try {
    const coins = await getCoinGeckoTrending(forceRefresh);
    return NextResponse.json(
      { coins },
      {
        headers: {
          'Cache-Control': forceRefresh ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=120',
        },
      },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Trending feed unavailable' },
      { status: 502 },
    );
  }
}

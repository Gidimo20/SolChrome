import { NextResponse } from 'next/server';
import { getMarketNews } from '@/lib/news';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const news = await getMarketNews();
    return NextResponse.json({ news, intervalMinutes: 30 }, { headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=300' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'News feed unavailable' }, { status: 502 });
  }
}

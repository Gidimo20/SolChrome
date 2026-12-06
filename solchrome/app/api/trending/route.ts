import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const headers: Record<string, string> = {};
    if (process.env.COINGECKO_PRO_API_KEY) headers['x-cg-pro-api-key'] = process.env.COINGECKO_PRO_API_KEY;
    const response = await fetch('https://pro-api.coingecko.com/api/v3/search/trending', { headers, next: { revalidate: 60 } });
    if (!response.ok) throw new Error('CoinGecko trending feed unavailable.');
    const data = await response.json();
    return NextResponse.json({ coins: (data.coins || []).map((item: any) => item.item).filter(Boolean) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Trending feed unavailable' }, { status: 502 });
  }
}

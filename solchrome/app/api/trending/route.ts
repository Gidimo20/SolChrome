import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const apiKey = process.env.COINGECKO_PRO_API_KEY;
    const headers: Record<string, string> = { accept: 'application/json' };
    if (apiKey) headers['x-cg-pro-api-key'] = apiKey;
    const baseUrl = apiKey ? 'https://pro-api.coingecko.com/api/v3/search/trending' : 'https://api.coingecko.com/api/v3/search/trending';
    const response = await fetch(baseUrl, { headers, next: { revalidate: 60 }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('CoinGecko trending feed unavailable.');
    const data = await response.json();
    return NextResponse.json({ coins: (data.coins || []).map((item: any) => item.item).filter(Boolean) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Trending feed unavailable' }, { status: 502 });
  }
}

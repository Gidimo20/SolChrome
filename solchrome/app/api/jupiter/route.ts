import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const inputMint = searchParams.get('inputMint');
  const outputMint = searchParams.get('outputMint');
  const amount = searchParams.get('amount');
  if (!inputMint || !outputMint || !amount || !/^\d+$/.test(amount) || Number(amount) <= 0) {
    return NextResponse.json({ error: 'Valid inputMint, outputMint and raw token amount are required.' }, { status: 400 });
  }
  try {
    const url = new URL('https://quote-api.jup.ag/v6/quote');
    url.searchParams.set('inputMint', inputMint);
    url.searchParams.set('outputMint', outputMint);
    url.searchParams.set('amount', amount);
    url.searchParams.set('slippageBps', '50');
    const response = await fetch(url, { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data?.error || 'Jupiter quote request failed.' }, { status: response.status });
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to reach Jupiter quote service.' }, { status: 502 });
  }
}

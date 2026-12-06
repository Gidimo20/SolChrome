import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function validKey(value: string | null): value is string {
  if (!value || value.length < 32 || value.length > 44) return false;
  try { new PublicKey(value); return true; } catch { return false; }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const inputMint = searchParams.get('inputMint');
  const outputMint = searchParams.get('outputMint');
  const amount = searchParams.get('amount');
  const taker = searchParams.get('taker');

  if (!validKey(inputMint) || !validKey(outputMint) || inputMint === outputMint) {
    return NextResponse.json({ error: 'Provide two different, valid Solana token mint addresses.' }, { status: 400 });
  }
  if (!amount || !/^\d{1,20}$/.test(amount) || BigInt(amount) <= 0n) {
    return NextResponse.json({ error: 'Amount must be a positive integer in the token’s smallest units.' }, { status: 400 });
  }
  if (taker && !validKey(taker)) return NextResponse.json({ error: 'Invalid taker wallet address.' }, { status: 400 });

  try {
    const url = new URL('https://api.jup.ag/swap/v2/order');
    url.searchParams.set('inputMint', inputMint);
    url.searchParams.set('outputMint', outputMint);
    url.searchParams.set('amount', amount);
    if (taker) url.searchParams.set('taker', taker);

    const headers: Record<string, string> = { accept: 'application/json' };
    if (process.env.JUPITER_API_KEY) headers['x-api-key'] = process.env.JUPITER_API_KEY;
    const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data?.errorMessage || data?.message || 'Jupiter could not find a quote.' }, { status: response.status });
    if (data?.errorMessage || data?.errorCode || !data?.outAmount) {
      return NextResponse.json({ error: data?.errorMessage || 'No route was returned for this pair and amount.' }, { status: 422 });
    }
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError' ? 'Jupiter request timed out. Please try again.' : 'Unable to reach Jupiter quote service.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

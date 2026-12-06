import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const mint = new URL(request.url).searchParams.get('mint')?.trim();
  if (!mint || mint.length < 32 || mint.length > 44) {
    return NextResponse.json({ error: 'Enter a valid Solana token mint address.' }, { status: 400 });
  }
  try { new PublicKey(mint); } catch {
    return NextResponse.json({ error: 'That address is not a valid Solana public key.' }, { status: 400 });
  }

  try {
    const response = await fetch(`https://api.rugcheck.xyz/v1/tokens/${mint}/report`, {
      headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data?.message || 'RugCheck report unavailable for this mint.' }, { status: response.status });
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError' ? 'RugCheck request timed out.' : 'Unable to reach RugCheck.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { scanToken } from '@/lib/scan';
import { isSolanaAddress } from '@/lib/solana';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 40;

export async function GET(request: NextRequest) {
  const mint = request.nextUrl.searchParams.get('mint')?.trim();
  if (!isSolanaAddress(mint)) return NextResponse.json({ error: 'Enter a valid Solana token mint address.' }, { status: 400 });
  const report = await scanToken(mint);
  if (!report) return NextResponse.json({ error: 'No token report is available. Check that this address is a token mint.' }, { status: 502 });
  return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
}

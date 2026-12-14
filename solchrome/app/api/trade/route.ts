// Prepares a trade for the visitor's wallet to sign. This server holds no keys and sends nothing.
import { NextRequest, NextResponse } from 'next/server';
import { RateLimitError } from '@/lib/arbitrage';
import { logError } from '@/lib/logger';
import { rpc } from '@/lib/rpc';
import { isSolanaAddress } from '@/lib/solana';
import { buildTrade, TradeRefused } from '@/lib/trade';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: noStore });
const within = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max;
const atoms = (usd: number) => BigInt(Math.ceil(usd * 1_000_000));

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const { wallet, mint, buyVenue, sellVenue, tradeSizeUsd, networkCostUsd, minProfitUsd } = body || {};
  if (!isSolanaAddress(wallet) || !isSolanaAddress(mint) || typeof buyVenue !== 'string' || typeof sellVenue !== 'string'
    || !within(tradeSizeUsd, 10, 100000) || !within(networkCostUsd, 0, 100) || !within(minProfitUsd, 0, 100000)) {
    return fail('That trade request is not valid.', 400);
  }
  try {
    const trade = await buildTrade({
      wallet, mint, buyVenue, sellVenue, sizeAtoms: atoms(tradeSizeUsd),
      // The sale must pay back the purchase, the network fees and the profit asked for.
      requiredAtoms: atoms(tradeSizeUsd + networkCostUsd + minProfitUsd),
    });
    return NextResponse.json(trade, { headers: noStore });
  } catch (error) {
    if (error instanceof TradeRefused) return fail(error.message, 409);
    if (error instanceof RateLimitError) return fail('Jupiter’s rate limit was reached. Try again in a minute.', 429);
    logError('trade', error, { mint });
    return fail('The trade could not be prepared.', 502);
  }
}

// Whether a sent transaction landed.
export async function GET(request: NextRequest) {
  const signature = request.nextUrl.searchParams.get('signature') || '';
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) return fail('That signature is not valid.', 400);
  const result = await rpc<{ value?: Array<{ err?: unknown; confirmationStatus?: string } | null> }>('getSignatureStatuses', [[signature]]);
  if (!result?.value) return fail('The status could not be read.', 502);
  const status = result.value[0];
  return NextResponse.json({
    status: !status ? 'pending' : status.err ? 'failed' : status.confirmationStatus === 'processed' ? 'pending' : 'confirmed',
  }, { headers: noStore });
}

import { NextRequest, NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { logError } from '@/lib/logger';
import { isSolanaAddress } from '@/lib/solana';
import { NATIVE_SOL, summarizeTransaction, type HeliusTransaction } from '@/lib/wallet';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Names are a convenience: history is still returned if this lookup fails.
async function symbolsFor(mints: string[]) {
  const symbols: Record<string, string> = { [NATIVE_SOL]: 'SOL' };
  if (!mints.length) return symbols;
  try {
    const response = await fetch(coinGeckoUrl('/onchain/networks/solana/tokens/multi/' + mints.slice(0, 30).join(',')), {
      headers: coinGeckoHeaders(), next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    for (const item of (await response.json()).data || []) {
      if (item.attributes?.address && item.attributes?.symbol) symbols[item.attributes.address] = item.attributes.symbol;
    }
  } catch (error) {
    logError('wallet-symbols', error);
  }
  return symbols;
}

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get('address')?.trim();
  const before = request.nextUrl.searchParams.get('before') || '';
  if (!isSolanaAddress(address) || (before && !/^[1-9A-HJ-NP-Za-km-z]{60,100}$/.test(before))) {
    return NextResponse.json({ error: 'Enter a valid Solana wallet address.' }, { status: 400 });
  }
  const key = process.env.HELIUS_API_KEY?.trim();
  if (!key) return NextResponse.json({ error: 'Wallet history needs a Helius API key on the server.' }, { status: 503 });
  try {
    const url = new URL('https://api-mainnet.helius-rpc.com/v0/addresses/' + address + '/transactions');
    url.searchParams.set('api-key', key);
    url.searchParams.set('limit', '25');
    if (before) url.searchParams.set('before', before);
    const response = await fetch(url, { next: { revalidate: 30 }, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Helius returned HTTP ' + response.status);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Unexpected history response.');
    const activity = rows.map((row: HeliusTransaction) => summarizeTransaction(row, address));
    const symbols = await symbolsFor([...new Set(activity.flatMap(item => item.changes.map(change => change.mint)))].filter(mint => mint !== NATIVE_SOL));
    return NextResponse.json({ address, activity, symbols, next: activity.length === 25 ? activity[24].signature : null });
  } catch (error) {
    logError('wallet', error, { address });
    return NextResponse.json({ error: 'Wallet history is unavailable right now.' }, { status: 502 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl, getCoinGeckoSolPrice } from '@/lib/coingecko';
import { balances, priceHoldings, type TokenAccounts, type TokenInfo } from '@/lib/holdings';
import { logError } from '@/lib/logger';
import { rpc } from '@/lib/rpc';
import { isSolanaAddress } from '@/lib/solana';
import { NATIVE_SOL } from '@/lib/wallet';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 40;

const PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const LOOKUPS = 10, PER_LOOKUP = 30;

async function tokenInfo(mints: string[]) {
  const known = new Map<string, TokenInfo>();
  const groups = Array.from({ length: Math.min(LOOKUPS, Math.ceil(mints.length / PER_LOOKUP)) }, (_, index) => mints.slice(index * PER_LOOKUP, (index + 1) * PER_LOOKUP));
  await Promise.all(groups.map(async group => {
    try {
      const response = await fetch(coinGeckoUrl('/onchain/networks/solana/tokens/multi/' + group.join(',')), {
        headers: coinGeckoHeaders(), next: { revalidate: 60 }, signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      for (const { attributes: item } of (await response.json()).data || []) {
        if (!item?.address) continue;
        const price = Number(item.price_usd), reserve = Number(item.total_reserve_in_usd);
        known.set(item.address, {
          name: item.name || item.symbol || 'Unknown token', symbol: item.symbol || '', image: /^https:/.test(item.image_url || '') ? item.image_url : null,
          priceUsd: price > 0 ? price : null, reserveUsd: reserve > 0 ? reserve : null, coinId: item.coingecko_coin_id || null,
        });
      }
    } catch (error) { logError('holdings-prices', error); }
  }));
  return known;
}

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get('address')?.trim();
  if (!isSolanaAddress(address)) return NextResponse.json({ error: 'Enter a valid Solana wallet address.' }, { status: 400 });
  const [sol, ...accounts] = await Promise.all([
    rpc<{ value?: number }>('getBalance', [address]),
    ...PROGRAMS.map(programId => rpc<TokenAccounts>('getTokenAccountsByOwner', [address, { programId }, { encoding: 'jsonParsed' }])),
  ]);
  // Part of a wallet would look like all of it, so anything missing is an error.
  if (typeof sol?.value !== 'number' || accounts.some(list => !Array.isArray(list?.value))) {
    return NextResponse.json({ error: 'Balances are unavailable right now.' }, { status: 502 });
  }
  const totals = balances(sol.value, accounts as TokenAccounts[]);
  const mints = [...totals.keys()].filter(mint => mint !== NATIVE_SOL);
  const [known, solPrice] = await Promise.all([tokenInfo(mints), getCoinGeckoSolPrice().catch(error => { logError('holdings-sol', error); return null; })]);
  known.set(NATIVE_SOL, { name: 'Solana', symbol: 'SOL', image: null, priceUsd: solPrice, reserveUsd: Infinity, coinId: 'solana' });
  const { holdings, totalUsd, leftOut } = priceHoldings(totals, known);
  return NextResponse.json({ address, holdings: holdings.slice(0, 100), count: holdings.length, totalUsd, leftOut, fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } });
}

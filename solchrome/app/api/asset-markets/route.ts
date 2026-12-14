import { NextRequest, NextResponse } from 'next/server';
import { isSolanaAddress } from '@/lib/solana';
import { getDexPools } from '@/lib/dex-pools';
import { jupiterBuild } from '@/lib/jupiter';
import {
  getDexDexSpreads, getDexEstimate, RateLimitError, resolveNetworkCost, selectVenues,
  SOLANA_USDC_MINT, type DexReference, type Quote,
} from '@/lib/arbitrage';
import { logError } from '@/lib/logger';
import { recordCheck, toCheckRow } from '@/lib/reality-check';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const jupiterQuote: Quote = async (inputMint, outputMint, amount, venue) => {
  const payload = await jupiterBuild({ inputMint, outputMint, amount, dexes: venue.labels });
  return payload?.outAmount && /^\d+$/.test(payload.outAmount) ? { outAmount: payload.outAmount, priceImpactPct: payload.priceImpactPct } : null;
};

export async function GET(request: NextRequest) {
  const mint = (request.nextUrl.searchParams.get('mint') || '').trim();
  const requestedSize = Number(request.nextUrl.searchParams.get('tradeSizeUsd') || 1000);
  const tradeSizeUsd = Number.isFinite(requestedSize) ? Math.min(100000, Math.max(10, requestedSize)) : 1000;
  if (!isSolanaAddress(mint)) return NextResponse.json({ error: 'A valid Solana mint address is required.' }, { status: 400 });
  const networkCostUsd = resolveNetworkCost(request.nextUrl.searchParams.get('networkCostUsd'));

  let dexMarkets: DexReference[] = [];
  let poolWarning = '';
  try { dexMarkets = await getDexPools(mint); }
  catch (error) {
    logError('dex-pools', error, { mint });
    poolWarning = 'Solana DEX pool data could not be loaded from CoinGecko.';
  }

  // One unrestricted quote shows where Jupiter itself would buy, including DEXs no pool index lists.
  const route = mint === SOLANA_USDC_MINT ? null : await jupiterBuild({ inputMint: SOLANA_USDC_MINT, outputMint: mint, amount: String(Math.round(tradeSizeUsd * 1_000_000)) })
    .catch(error => { if (!(error instanceof RateLimitError)) logError('dex-route', error, { mint }); return null; });
  const routeLabels = route?.routePlan?.flatMap(step => step.swapInfo?.label || []) || [];
  const venues = selectVenues(dexMarkets, routeLabels, process.env.JUPITER_API_KEY ? 4 : 3);
  const result = mint === SOLANA_USDC_MINT
    ? { estimate: null, warning: 'Estimates are priced in USDC, so USDC has nothing to compare against.', rateLimited: false }
    : await getDexEstimate({
      mint, venues, tradeSizeUsd, networkCostUsd,
      quote: (...args) => jupiterQuote(...args).catch(error => {
        if (!(error instanceof RateLimitError)) logError('dex-quote', error, { mint, venue: args[3].id });
        throw error;
      }),
    });

  const dexDexSpreads = getDexDexSpreads(dexMarkets);
  await recordCheck(toCheckRow({ mint, spread: dexDexSpreads[0], estimate: result.estimate, rateLimited: result.rateLimited }));

  return NextResponse.json({
    mint,
    source: 'Jupiter single-DEX quotes + CoinGecko Onchain pools',
    fetchedAt: new Date().toISOString(),
    venuesQuoted: venues.map(venue => venue.name),
    dexMarkets,
    dexDexSpreads,
    estimate: result.estimate,
    rateLimited: result.rateLimited,
    warnings: [result.warning, poolWarning].filter(Boolean),
    limitation: 'The estimate takes one Jupiter quote to buy with USDC on one DEX and one to sell on another, so it includes pool fees and price impact at the selected size. USDC is treated as one dollar. It subtracts an assumed network cost. The two swaps are quoted separately, so prices can move before a trade, and it does not include failed transactions, MEV, token account rent or tax. Pool price differences are indicative only.',
    // Never stored by the CDN either: an old estimate is worse than none.
  }, { headers: { 'Cache-Control': 'no-store' } });
}

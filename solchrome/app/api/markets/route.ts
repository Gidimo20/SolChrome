import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { getSolPrice } from '@/lib/birdeye';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Market = {
  address?: string; source?: string; liquidity?: number; volume24h?: number; volume24hUSD?: number;
  price?: number | string; priceUsd?: number | string;
  base?: { address?: string; symbol?: string; name?: string };
  quote?: { address?: string; symbol?: string; name?: string };
};
type DexPair = {
  chainId?: string; dexId?: string; url?: string; pairAddress?: string;
  baseToken?: { address?: string; symbol?: string }; quoteToken?: { address?: string; symbol?: string };
  priceUsd?: string; priceNative?: string; liquidity?: { usd?: number }; volume?: { h24?: number };
};

function validMint(value: string | null): value is string {
  if (!value || value.length < 32 || value.length > 44) return false;
  try { new PublicKey(value); return true; } catch { return false; }
}

function makeSpread(markets: Array<{ dex: string; priceUsd: number; liquidityUsd: number; volume24hUsd: number; url: string }>) {
  const eligible = markets.filter(m => m.liquidityUsd >= 10000 && m.volume24hUsd >= 1000);
  const cheapest = [...eligible].sort((a, b) => a.priceUsd - b.priceUsd)[0];
  const richest = [...eligible].sort((a, b) => b.priceUsd - a.priceUsd)[0];
  if (!cheapest || !richest || cheapest.dex === richest.dex || richest.priceUsd <= cheapest.priceUsd) return null;
  return {
    buyVenue: cheapest.dex, sellVenue: richest.dex,
    buyPriceUsd: cheapest.priceUsd, sellPriceUsd: richest.priceUsd,
    grossSpreadUsdPerToken: richest.priceUsd - cheapest.priceUsd,
    grossSpreadPct: ((richest.priceUsd - cheapest.priceUsd) / cheapest.priceUsd) * 100,
    buyLiquidityUsd: cheapest.liquidityUsd, sellLiquidityUsd: richest.liquidityUsd,
    buyPairUrl: cheapest.url, sellPairUrl: richest.url,
    classification: 'INDICATIVE_SPOT_SPREAD',
  };
}

async function getBirdeyeMarkets(mint: string) {
  const key = process.env.BIRDEYE_API_KEY;
  if (!key) return null;
  try {
    const url = new URL('https://public-api.birdeye.so/defi/v2/markets');
    url.searchParams.set('address', mint);
    url.searchParams.set('time_frame', '24h');
    url.searchParams.set('sort_by', 'liquidity');
    url.searchParams.set('sort_type', 'desc');
    url.searchParams.set('offset', '0');
    url.searchParams.set('limit', '20');
    const response = await fetch(url, {
      headers: { 'X-API-KEY': key, 'x-chain': 'solana', accept: 'application/json' },
      cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const items: Market[] = Array.isArray(payload?.data?.items) ? payload.data.items : [];
    let solUsd = 0;
    if (items.some(item => String(item.quote?.symbol || '').toUpperCase() === 'SOL')) {
      try { solUsd = (await getSolPrice()).price; } catch { solUsd = 0; }
    }
    const byVenue = new Map<string, { dex: string; pairAddress: string; url: string; priceUsd: number; liquidityUsd: number; volume24hUsd: number; baseSymbol: string; quoteSymbol: string; pairCreatedAt: number | null }>();
    for (const item of items) {
      if (!item.address || item.base?.address !== mint || !item.source) continue;
      const quoteSymbol = String(item.quote?.symbol || '').toUpperCase();
      const rawPrice = Number(item.priceUsd ?? item.price);
      let priceUsd = rawPrice;
      if (item.priceUsd === undefined && !['USD', 'USDC', 'USDT', 'USDS', 'USDE'].includes(quoteSymbol)) {
        if (quoteSymbol === 'SOL' && solUsd > 0) priceUsd = rawPrice * solUsd;
        else continue;
      }
      const liquidityUsd = Number(item.liquidity || 0);
      const volume24hUsd = Number(item.volume24hUSD ?? item.volume24h ?? 0);
      if (!Number.isFinite(priceUsd) || priceUsd <= 0 || !Number.isFinite(liquidityUsd)) continue;
      const dex = String(item.source);
      const normalized = {
        dex, pairAddress: item.address,
        url: 'https://birdeye.so/token/' + mint + '?chain=solana',
        priceUsd, liquidityUsd, volume24hUsd,
        baseSymbol: item.base?.symbol || 'TOKEN', quoteSymbol: item.quote?.symbol || '—',
        pairCreatedAt: null,
      };
      const previous = byVenue.get(dex);
      if (!previous || normalized.liquidityUsd > previous.liquidityUsd) byVenue.set(dex, normalized);
    }
    const markets = [...byVenue.values()].sort((a, b) => b.liquidityUsd - a.liquidityUsd);
    return markets.length ? markets : null;
  } catch { return null; }
}

async function getDexScreenerMarkets(mint: string) {
  const response = await fetch('https://api.dexscreener.com/latest/dex/tokens/' + encodeURIComponent(mint), {
    headers: { accept: 'application/json' }, next: { revalidate: 15 }, signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('DEX market index is temporarily unavailable.');
  const payload = await response.json();
  const pairs: DexPair[] = Array.isArray(payload?.pairs) ? payload.pairs : [];
  const byVenue = new Map<string, { dex: string; pairAddress: string; url: string; priceUsd: number; liquidityUsd: number; volume24hUsd: number; baseSymbol: string; quoteSymbol: string; pairCreatedAt: number | null }>();
  for (const pair of pairs) {
    if (pair.chainId !== 'solana' || !pair.dexId || !pair.pairAddress) continue;
    const baseIsToken = pair.baseToken?.address === mint;
    const quoteIsToken = pair.quoteToken?.address === mint;
    if (!baseIsToken && !quoteIsToken) continue;
    const basePriceUsd = Number(pair.priceUsd);
    const nativePrice = Number(pair.priceNative);
    const priceUsd = baseIsToken ? basePriceUsd : (nativePrice > 0 ? basePriceUsd / nativePrice : 0);
    const liquidityUsd = Number(pair.liquidity?.usd || 0);
    if (!Number.isFinite(priceUsd) || priceUsd <= 0 || !Number.isFinite(liquidityUsd)) continue;
    const dex = pair.dexId;
    const item = {
      dex, pairAddress: pair.pairAddress, url: pair.url || 'https://dexscreener.com/solana/' + pair.pairAddress,
      priceUsd, liquidityUsd, volume24hUsd: Number(pair.volume?.h24 || 0),
      baseSymbol: pair.baseToken?.symbol || 'TOKEN', quoteSymbol: pair.quoteToken?.symbol || '—',
      pairCreatedAt: null,
    };
    const previous = byVenue.get(dex);
    if (!previous || item.liquidityUsd > previous.liquidityUsd) byVenue.set(dex, item);
  }
  return [...byVenue.values()].sort((a, b) => b.liquidityUsd - a.liquidityUsd);
}

export async function GET(request: NextRequest) {
  const mint = new URL(request.url).searchParams.get('mint') || 'So11111111111111111111111111111111111111112';
  if (!validMint(mint)) return NextResponse.json({ error: 'Enter a valid Solana token mint address.' }, { status: 400 });
  try {
    const birdeyeMarkets = await getBirdeyeMarkets(mint);
    const markets = birdeyeMarkets || await getDexScreenerMarkets(mint);
    const source = birdeyeMarkets ? 'Birdeye Markets' : 'DexScreener pair index';
    return NextResponse.json({
      mint, source, fetchedAt: new Date().toISOString(), markets, spread: makeSpread(markets),
      methodology: 'One highest-liquidity pool per DEX is compared. A displayed spread is indicative spot pricing only, not an executable arbitrage or net profit. It excludes pool fees, slippage, price impact, priority fees, network costs and routing constraints.',
      filters: { minLiquidityUsd: 10000, minVolume24hUsd: 1000 },
    }, { headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30' } });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError' ? 'DEX market request timed out.' : error instanceof Error ? error.message : 'Could not load DEX markets.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

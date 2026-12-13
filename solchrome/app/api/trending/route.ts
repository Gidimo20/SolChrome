import { NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Resource = { id?: string; attributes?: Record<string, any>; relationships?: Record<string, { data?: { id?: string } }> };
type TrendingAsset = { id: string; name: string; symbol: string; mint: string; image?: string | null; priceUsd: number | null; change24hPct: number | null; liquidityUsd: number; volume24hUsd: number; poolAddress: string; dex: string; coingeckoId?: string | null };

async function coinGeckoJson(path: string) {
  const response = await fetch(coinGeckoUrl(path), { headers: coinGeckoHeaders(), cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`CoinGecko Solana trending pools returned HTTP ${response.status}.`);
  return response.json();
}
const SOL = 'So11111111111111111111111111111111111111112';
const stableSymbols = new Set(['USDC','USDT','USDS','DAI','USDE','USDG','FDUSD','PYUSD']);
const wrappedCoinIdsBySymbol: Record<string, Set<string>> = {
  WETH: new Set(['weth']),
  WBTC: new Set(['wrapped-bitcoin']),
  WBNB: new Set(['binancecoin']),
  WAVAX: new Set(['avalanche-2']),
  WMATIC: new Set(['matic-network']),
  WFTM: new Set(['fantom']),
  WLINK: new Set(['chainlink']),
  WNEAR: new Set(['near']),
  WADA: new Set(['cardano']),
};

export async function GET(request: Request) {
  const forceRefresh = new URL(request.url).searchParams.get('refresh') === '1';
  try {
    const data = await coinGeckoJson('/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1');
    const included: Resource[] = Array.isArray(data.included) ? data.included : [];
    const includedById = new Map(included.map(item => [item.id || '', item]));
    const assets = new Map<string, TrendingAsset>();
    for (const pool of (Array.isArray(data.data) ? data.data : []) as Resource[]) {
      const attr = pool.attributes || {};
      const liquidity = Number(attr.reserve_in_usd || 0), volume = Number(attr.volume_usd?.h24 || 0);
      if (!Number.isFinite(liquidity) || liquidity < 100_000) continue;
      const baseId = pool.relationships?.base_token?.data?.id || '', quoteId = pool.relationships?.quote_token?.data?.id || '';
      const dexId = pool.relationships?.dex?.data?.id || '';
      const poolAddress = String(attr.address || pool.id?.split('_').slice(1).join('_') || '');
      const dex = includedById.get(dexId)?.attributes?.name || dexId || 'Solana DEX';
      // A pool's figures describe the token being traded, not the SOL or dollars it is paired with.
      const subject = [baseId, quoteId].filter(id => id.startsWith('solana_') && !stableSymbols.has(String(includedById.get(id)?.attributes?.symbol || '').toUpperCase()))
        .sort((a, b) => Number(a === 'solana_' + SOL) - Number(b === 'solana_' + SOL))[0];
      for (const tokenId of subject ? [subject] : []) {
        const tokenAttr = includedById.get(tokenId)?.attributes || {};
        const mint = String(tokenAttr.address || tokenId.split('_').slice(1).join('_') || '');
        const symbol = String(tokenAttr.symbol || '').toUpperCase();
        const coingeckoId = String(tokenAttr.coingecko_coin_id || '');
        if (!mint) continue;
        const verifiedWrappedCoinIds = wrappedCoinIdsBySymbol[symbol];
        if (verifiedWrappedCoinIds && (!verifiedWrappedCoinIds.has(coingeckoId) || liquidity < 5_000_000)) continue;
        const isBase = tokenId === baseId, price = Number(isBase ? attr.base_token_price_usd : attr.quote_token_price_usd);
        const change = isBase && attr.price_change_percentage?.h24 != null ? Number(attr.price_change_percentage.h24) : Number.NaN;
        const candidate: TrendingAsset = { id: mint, name: String(tokenAttr.name || symbol || 'Solana token'), symbol: symbol || 'TOKEN', mint,
          image: tokenAttr.image_url || null, priceUsd: Number.isFinite(price) && price > 0 ? price : null,
          change24hPct: Number.isFinite(change) ? change : null, liquidityUsd: liquidity,
          volume24hUsd: Number.isFinite(volume) ? volume : 0, poolAddress, dex: String(dex), coingeckoId: coingeckoId || null };
        const previous = assets.get(mint);
        if (!previous || candidate.liquidityUsd > previous.liquidityUsd) assets.set(mint, candidate);
      }
    }
    const coins = [...assets.values()].slice(0,20);
    return NextResponse.json({ coins, network: 'solana', source: 'CoinGecko Onchain API / GeckoTerminal', fetchedAt: new Date().toISOString(),
      filters: { minPoolLiquidityUsd: 100_000, minWrappedPoolLiquidityUsd: 5_000_000, verifiedWrappedAssets: Object.fromEntries(Object.entries(wrappedCoinIdsBySymbol).map(([symbol, ids]) => [symbol, [...ids]])), chain: 'Solana' }, message: coins.length ? '' : 'No trending Solana assets with a pool of at least $100k were returned.' },
      { headers: { 'Cache-Control': forceRefresh ? 'no-store' : 'public, s-maxage=30, stale-while-revalidate=60' } });
  } catch (error) { logError('trending', error); return NextResponse.json({ error: error instanceof Error ? error.message : 'Solana trending feed unavailable' }, { status: 502 }); }
}

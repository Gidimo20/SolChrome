import { NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Json = Record<string, any>;
type TrendingAsset = {
  id:string; name:string; symbol:string; mint:string; image:string|null; priceUsd:number|null;
  change1hPct:number|null; change24hPct:number|null; volume24hUsd:number; marketCapUsd:number;
  liquidityUsd:number; poolAddress:string; dex:string; coingeckoId:string; source:'CoinGecko';
};
let cache: { coins: TrendingAsset[]; fetchedAt: string; trendingIds: string[] } | null = null;
let cacheAt = 0;
let pending: Promise<typeof cache> | null = null;
let platformCache: Map<string,string> | null = null;
let platformCacheAt = 0;
let failures = 0;
let retryAfter = 0;

async function cg(path:string) {
  const response = await fetch(coinGeckoUrl(path), { headers: coinGeckoHeaders(), cache:'no-store', signal:AbortSignal.timeout(12000) });
  if (!response.ok) {
    if (response.status === 429) { failures++; retryAfter = Date.now() + Math.min(300000, 15000 * (2 ** Math.min(failures - 1, 5))); }
    throw new Error('CoinGecko request failed with HTTP ' + response.status);
  }
  failures = 0; retryAfter = 0;
  return response.json();
}
async function getPlatforms() {
  if (platformCache && Date.now() - platformCacheAt < 6 * 60 * 60 * 1000) return platformCache;
  const rows = await cg('/coins/list?include_platform=true') as Json[];
  const map = new Map<string,string>();
  for (const row of rows) {
    const address = String(row.platforms?.solana || '').trim();
    if (row.id && address) map.set(String(row.id), address);
  }
  platformCache = map; platformCacheAt = Date.now();
  return map;
}
async function loadTrending() {
  const [trendingData, categoryMarkets, platforms, poolData] = await Promise.all([
    cg('/search/trending'),
    cg('/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=100&page=1&sparkline=false&price_change_percentage=1h%2C24h'),
    getPlatforms(),
    cg('/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1'),
  ]);
  const trendingIds = (trendingData.coins || []).map((entry:Json)=>String(entry.item?.id || '')).filter(Boolean);
  const trendingMarkets = trendingIds.length
    ? await cg('/coins/markets?vs_currency=usd&ids=' + encodeURIComponent(trendingIds.join(',')) + '&sparkline=false&price_change_percentage=1h%2C24h')
    : [];
  const marketRows = new Map<string,Json>();
  for (const row of [...(Array.isArray(categoryMarkets)?categoryMarkets:[]), ...(Array.isArray(trendingMarkets)?trendingMarkets:[])]) marketRows.set(String(row.id),row);
  const included:Json[] = Array.isArray(poolData.included) ? poolData.included : [];
  const byId = new Map(included.map((item:Json)=>[String(item.id || ''),item]));
  const liquidityByMint = new Map<string,{liquidity:number;pool:string;dex:string}>();
  for (const pool of (poolData.data || []) as Json[]) {
    const attr = pool.attributes || {};
    const liquidity = Number(attr.reserve_in_usd || 0);
    const poolAddress = String(attr.address || pool.id?.split('_').slice(1).join('_') || '');
    const dexId = pool.relationships?.dex?.data?.id || '';
    const dex = String((byId.get(dexId) as Json | undefined)?.attributes?.name || dexId || 'Solana DEX');
    for (const rel of [pool.relationships?.base_token?.data, pool.relationships?.quote_token?.data]) {
      const token = byId.get(String(rel?.id || '')) as Json | undefined;
      const mint = String(token?.attributes?.address || '');
      if (!mint || !Number.isFinite(liquidity)) continue;
      const previous = liquidityByMint.get(mint);
      if (!previous || liquidity > previous.liquidity) liquidityByMint.set(mint,{liquidity,pool:poolAddress,dex});
    }
  }
  const coins:TrendingAsset[] = [];
  for (const row of marketRows.values()) {
    const id = String(row.id || '');
    const mint = platforms.get(id) || '';
    const pool = liquidityByMint.get(mint);
    if (!id || !mint || !pool) continue;
    const price = Number(row.current_price);
    coins.push({
      id:mint, name:String(row.name || row.symbol || 'Solana token'), symbol:String(row.symbol || 'TOKEN').toUpperCase(),
      mint, image:row.image || null, priceUsd:Number.isFinite(price)&&price>0?price:null,
      change1hPct:Number.isFinite(Number(row.price_change_percentage_1h_in_currency))?Number(row.price_change_percentage_1h_in_currency):null,
      change24hPct:Number.isFinite(Number(row.price_change_percentage_24h))?Number(row.price_change_percentage_24h):null,
      volume24hUsd:Number(row.total_volume || 0), marketCapUsd:Number(row.market_cap || 0),
      liquidityUsd:pool.liquidity, poolAddress:pool.pool, dex:pool.dex, coingeckoId:id, source:'CoinGecko',
    });
  }
  // Preserve the existing liquidity-first ranking, now constrained to CoinGecko-verified Solana contracts.
  coins.sort((a,b)=>b.liquidityUsd-a.liquidityUsd);
  return { coins:coins.slice(0,6), fetchedAt:new Date().toISOString(), trendingIds };
}
export async function GET() {
  try {
    if (cache && Date.now()-cacheAt < 12000) return NextResponse.json({ ...cache, source:'CoinGecko Trending + Markets + Solana platform verification' }, { headers:{'Cache-Control':'public, s-maxage=12, stale-while-revalidate=30'} });
    if (cache && Date.now() < retryAfter) return NextResponse.json({ ...cache, stale:true, source:'CoinGecko cached fallback' }, { headers:{'Cache-Control':'no-store'} });
    if (!pending) pending = loadTrending().then(value=>{ cache=value; cacheAt=Date.now(); return value; }).catch(error=>{ if(cache) return cache; throw error; }).finally(()=>{pending=null;});
    const result = await pending;
    return NextResponse.json({ ...result, source:'CoinGecko Trending + Markets + platforms.solana verification', stale:Date.now()-cacheAt>12000 }, { headers:{'Cache-Control':'public, s-maxage=12, stale-while-revalidate=30'} });
  } catch (error) {
    if (cache) return NextResponse.json({ ...cache, stale:true, source:'CoinGecko last-good cache', warning:'CoinGecko temporarily unavailable; showing last good data.' }, { headers:{'Cache-Control':'no-store'} });
    return NextResponse.json({ error:error instanceof Error?error.message:'CoinGecko trending feed unavailable' }, { status:502 });
  }
}

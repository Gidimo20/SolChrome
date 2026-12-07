import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { getSolanaContractAddress } from '@/lib/rwa-platform';

export const runtime = 'nodejs';
export const revalidate = 300;

type Token = {
  id?: string;
  attributes?: { address?: string; name?: string; symbol?: string; coingecko_coin_id?: string | null };
};
type Pool = {
  relationships?: { base_token?: { data?: { id?: string } }; quote_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
  attributes?: { name?: string; address?: string; reserve_in_usd?: string | null; volume_usd?: { h24?: string | null } };
};
type PoolPayload = { data?: Pool[]; included?: Token[] };
type TrendingResponse = { coins?: { item?: { id?: string; name?: string; symbol?: string } }[] };
type CoinDetails = { id?: string; name?: string; symbol?: string; platforms?: Record<string, string> };
type RwaMarket = { id?: string; name?: string; symbol?: string; asset_type?: string; tokenized_market_data?: { market_cap?: number | null; total_volume?: number | null } };
type RwaDetails = { id?: string; name?: string; tokens?: { id?: string; name?: string; symbol?: string; platforms?: Record<string, string>; detail_platforms?: Record<string, { contract_address?: string | null } | undefined> }[] };
type Candidate = {
  mint: string; name: string; symbol: string; coinId: string; liquidityUsd: number;
  volume24hUsd: number; poolName: string; dex: string; discoverySources: string[];
};
const number = (value: unknown) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
const stableSymbols = new Set(['USDC', 'USDT', 'USDG', 'USDS', 'USDE', 'DAI', 'USDC.E', 'UXD', 'USDT.E', 'PYUSD']);

async function cgJson<T>(path: string, cacheSeconds = 300): Promise<T> {
  const response = await fetch(coinGeckoUrl(path), {
    headers: coinGeckoHeaders(),
    next: { revalidate: cacheSeconds },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const error = new Error(response.status === 429 ? 'CoinGecko rate limit reached during discovery.' : 'A CoinGecko discovery endpoint is unavailable.') as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return response.json() as Promise<T>;
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const output: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try { output[index] = await worker(items[index]); }
      catch { output[index] = undefined as R; }
    }
  });
  await Promise.all(runners);
  return output;
}

function validMint(value: string | undefined): string {
  const mint = value?.trim() || '';
  if (!mint) return '';
  try { return new PublicKey(mint).toBase58(); } catch { return ''; }
}

export async function GET(request: NextRequest) {
  const requestedLiquidity = Number(request.nextUrl.searchParams.get('minLiquidityUsd') || 25000);
  const requestedVolume = Number(request.nextUrl.searchParams.get('minVolume24hUsd') || 10000);
  const minimumLiquidityUsd = Number.isFinite(requestedLiquidity) ? Math.min(1000000000, Math.max(0, requestedLiquidity)) : 25000;
  const minimumVolume24hUsd = Number.isFinite(requestedVolume) ? Math.min(1000000000, Math.max(0, requestedVolume)) : 10000;

  // Each source is independent: a plan restriction on one CoinGecko endpoint should
  // not erase candidates returned by the other CoinGecko discovery endpoints.
  const [trendingResult, poolResult, rwaResult] = await Promise.allSettled([
    cgJson<TrendingResponse>('/search/trending', 300),
    cgJson<PoolPayload>('/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1', 300),
    cgJson<RwaMarket[]>('/rwas/markets?order=market_cap_desc&per_page=250&page=1', 3600),
  ]);

  const errors: string[] = [];
  const trendingCoins = trendingResult.status === 'fulfilled'
    ? (trendingResult.value.coins || []).flatMap(row => row.item?.id ? [row.item] : []).slice(0, 12)
    : [];
  if (trendingResult.status === 'rejected') errors.push('CoinGecko trending search unavailable.');
  const trendingPools = poolResult.status === 'fulfilled' ? poolResult.value : null;
  if (poolResult.status === 'rejected') errors.push('CoinGecko Solana trending-pool index unavailable.');
  const rwaMarkets = rwaResult.status === 'fulfilled'
    ? (Array.isArray(rwaResult.value) ? rwaResult.value : []).filter(item => item.id).slice(0, 12)
    : [];
  if (rwaResult.status === 'rejected') errors.push('CoinGecko RWA catalogue unavailable.');

  // Resolve trending CoinGecko coin IDs to their Solana platform mints.
  const trendingDetails = await mapLimit(trendingCoins, 3, item =>
    cgJson<CoinDetails>('/coins/' + encodeURIComponent(item.id as string) + '?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false', 900),
  );
  const seeded = new Map<string, { coinId: string; name: string; symbol: string; sources: string[] }>();
  for (const detail of trendingDetails) {
    const mint = validMint(detail?.platforms?.solana);
    if (!mint || !detail?.id) continue;
    seeded.set(mint, { coinId: detail.id, name: detail.name || detail.symbol || detail.id, symbol: (detail.symbol || '').toUpperCase(), sources: ['CoinGecko trending search'] });
  }

  // Resolve a bounded slice of the CoinGecko RWA catalogue into issuer-specific Solana mints.
  const rwaDetails = await mapLimit(rwaMarkets, 3, item =>
    cgJson<RwaDetails>('/rwas/' + encodeURIComponent(item.id as string) + '?tokens=true', 3600),
  );
  for (let index = 0; index < rwaDetails.length; index++) {
    for (const token of rwaDetails[index]?.tokens || []) {
      const mint = validMint(getSolanaContractAddress(token));
      if (!mint || !token.id) continue;
      const current = seeded.get(mint);
      const source = 'CoinGecko RWA catalogue';
      if (current) current.sources.push(source);
      else seeded.set(mint, { coinId: token.id, name: token.name || rwaMarkets[index]?.name || token.symbol || token.id, symbol: (token.symbol || '').toUpperCase(), sources: [source] });
    }
  }

  const candidates = new Map<string, Candidate>();
  const addPoolCandidates = (payload: PoolPayload | null, source: string) => {
    if (!payload) return;
    const included = new Map<string, Token>((payload.included || []).map(token => [token.id || '', token]));
    for (const pool of payload.data || []) {
      const attrs = pool.attributes || {};
      const liquidityUsd = number(attrs.reserve_in_usd);
      const volume24hUsd = number(attrs.volume_usd?.h24);
      if (liquidityUsd < minimumLiquidityUsd || volume24hUsd < minimumVolume24hUsd) continue;
      const dex = (pool.relationships?.dex?.data?.id || '').replace(/^solana_/, '');
      const base = included.get(pool.relationships?.base_token?.data?.id || '');
      const quote = included.get(pool.relationships?.quote_token?.data?.id || '');
      for (const token of [base, quote]) {
        const mint = validMint(token?.attributes?.address);
        const symbol = (token?.attributes?.symbol || '').toUpperCase();
        const coinId = token?.attributes?.coingecko_coin_id || seeded.get(mint)?.coinId || '';
        if (!mint || !coinId || !symbol || stableSymbols.has(symbol)) continue;
        const seed = seeded.get(mint);
        const current = candidates.get(mint);
        if (!current || liquidityUsd > current.liquidityUsd) {
          candidates.set(mint, {
            mint, name: token?.attributes?.name || seed?.name || symbol, symbol, coinId,
            liquidityUsd, volume24hUsd, poolName: attrs.name || '', dex,
            discoverySources: [...new Set([source, ...(seed?.sources || [])])],
          });
        } else if (seed) {
          current.discoverySources = [...new Set([...current.discoverySources, ...seed.sources])];
        }
      }
    }
  };

  addPoolCandidates(trendingPools, 'CoinGecko Onchain trending pools');

  // Use the wider CoinGecko trending and RWA indexes to seed additional mint lookups.
  // Fetch each seeded mint's indexed pools, then apply the same liquidity/volume filters.
  const poolSeeds = [...seeded.entries()].slice(0, 20);
  const seededPoolResults = await mapLimit(poolSeeds, 3, ([mint]) =>
    cgJson<PoolPayload>('/onchain/networks/solana/tokens/' + encodeURIComponent(mint) + '/pools?include=base_token,quote_token,dex&page=1', 300),
  );
  for (const payload of seededPoolResults) addPoolCandidates(payload, 'CoinGecko indexed token pools');

  const assets = [...candidates.values()]
    .sort((a, b) => (b.liquidityUsd * 0.6 + b.volume24hUsd * 0.4) - (a.liquidityUsd * 0.6 + a.volume24hUsd * 0.4))
    .slice(0, 12);

  if (!assets.length && errors.length === 3) {
    return NextResponse.json({ error: 'CoinGecko discovery sources are currently unavailable.', warnings: errors }, { status: 503 });
  }

  return NextResponse.json({
    source: 'CoinGecko Search/Trending + Onchain Solana pools + RWA catalogue',
    fetchedAt: new Date().toISOString(),
    filters: { minimumLiquidityUsd, minimumVolume24hUsd },
    discoverySources: ['CoinGecko /search/trending', 'CoinGecko /onchain/networks/solana/trending_pools', 'CoinGecko /onchain/networks/solana/tokens/{mint}/pools', 'CoinGecko /rwas/markets and /rwas/{id}?tokens=true'],
    candidateCount: assets.length,
    assets,
    warnings: errors,
    limitation: 'CoinGecko remains the primary discovery and market-intelligence source. Candidates must have a CoinGecko ID, an indexed Solana mint and an indexed Solana pool that passes the liquidity/volume filters. Coverage is limited to CoinGecko-indexed trending assets, a bounded RWA catalogue sample and each seed token’s indexed pools; this is not a complete Solana mint registry or a guarantee of CEX market availability.',
  }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
}

import { NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { getSolanaContractAddress } from '@/lib/rwa-platform';

export const runtime = 'nodejs';
export const revalidate = 3600;

type RwaMarket = {
  id?: string; name?: string; symbol?: string; asset_type?: 'stock' | 'etf' | 'commodity';
  image?: { small?: string; thumb?: string };
};
type RwaToken = {
  id?: string; name?: string; symbol?: string;
  platforms?: Record<string, string>;
  detail_platforms?: Record<string, { contract_address?: string | null } | undefined>;
  issuer_details?: { id?: string; name?: string };
};
type RwaDetails = { id?: string; name?: string; asset_type?: 'stock' | 'etf' | 'commodity'; tokens?: RwaToken[] };
type MarketCoin = {
  id?: string; name?: string; symbol?: string; current_price?: number; market_cap?: number;
  total_volume?: number; price_change_percentage_24h?: number; image?: string;
};
type CoinPlatform = { id?: string; symbol?: string; name?: string; platforms?: Record<string, string> };

async function coinGeckoJson<T>(path: string, revalidateSeconds = 3600): Promise<T> {
  const response = await fetch(coinGeckoUrl(path), {
    headers: coinGeckoHeaders(),
    next: { revalidate: revalidateSeconds },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const error = new Error('CoinGecko Solana asset discovery is temporarily unavailable.') as Error & { status?: number };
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

export async function GET() {
  try {
    // Pull the broad Solana ecosystem market category and the platform map once.
    // This discovers many more exchange-traded Solana assets than the RWA catalogue alone.
    const [solanaMarketPages, coinList, marketRows] = await Promise.all([
      // Fetch several ranked pages so the catalogue is not limited to the first
      // 250 Solana ecosystem assets. Keep the page count bounded for API safety.
      mapLimit([1, 2, 3, 4, 5], 2, page =>
        coinGeckoJson<MarketCoin[]>(
          '/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=250&page=' + page + '&sparkline=false&price_change_percentage=24h',
          3600,
        ),
      ),
      coinGeckoJson<CoinPlatform[]>('/coins/list?include_platform=true', 3600),
      coinGeckoJson<RwaMarket[]>(
        '/rwas/markets?order=market_cap_desc&per_page=250&page=1&price_change_percentage=24h',
        3600,
      ),
    ]);
    const solanaMarkets = solanaMarketPages.flatMap(page => Array.isArray(page) ? page : []);
    const uniqueSolanaMarkets = [...new Map(solanaMarkets.filter(coin => coin.id).map(coin => [coin.id as string, coin] as [string, MarketCoin])).values()];

    const platformById = new Map(
      (Array.isArray(coinList) ? coinList : [])
        .filter(coin => coin.id)
        .map(coin => [coin.id as string, coin] as [string, CoinPlatform]),
    );

    const tokenAssets = uniqueSolanaMarkets.flatMap(coin => {
      if (!coin.id) return [];
      const mint = platformById.get(coin.id)?.platforms?.solana?.trim();
      if (!mint) return [];
      return [{
        id: coin.id,
        rwaId: '',
        underlyingName: 'Solana ecosystem',
        name: coin.name || coin.id,
        symbol: (coin.symbol || '').toUpperCase(),
        image: coin.image || null,
        mint,
        issuer: 'Solana ecosystem',
        issuerId: null,
        assetType: 'token' as const,
        categories: ['token', 'solana'],
        priceUsd: Number(coin.current_price || 0),
        marketCapUsd: Number(coin.market_cap || 0),
        volume24hUsd: Number(coin.total_volume || 0),
        change24hPct: Number(coin.price_change_percentage_24h || 0),
        source: 'CoinGecko Solana ecosystem category + Solana platform mapping',
      }];
    });

    // Keep the existing issuer-specific tokenized stock, ETF and commodity discovery.
    const candidates = (Array.isArray(marketRows) ? marketRows : [])
      .filter(asset => Boolean(asset.id))
      .slice(0, 20);
    const details = await mapLimit(candidates, 3, async asset =>
      coinGeckoJson<RwaDetails>('/rwas/' + encodeURIComponent(asset.id as string) + '?tokens=true', 3600),
    );

    const rwaCandidates = new Map<string, {
      token: RwaToken; rwa: RwaMarket; rwaId: string; rwaName: string; assetType: string;
    }>();
    for (let index = 0; index < details.length; index++) {
      const detail = details[index];
      const market = candidates[index];
      if (!detail || !market) continue;
      for (const token of detail.tokens || []) {
        const mint = getSolanaContractAddress(token);
        if (!mint || !token.id || rwaCandidates.has(mint)) continue;
        rwaCandidates.set(mint, {
          token, rwa: market, rwaId: detail.id || market.id || '',
          rwaName: detail.name || market.name || token.name || 'Tokenized asset',
          assetType: detail.asset_type || market.asset_type || 'rwa',
        });
      }
    }

    const rwaIds = [...new Set([...rwaCandidates.values()].map(item => item.token.id as string))];
    const rwaMarketData = rwaIds.length
      ? await coinGeckoJson<MarketCoin[]>(
          '/coins/markets?vs_currency=usd&ids=' + rwaIds.map(encodeURIComponent).join(',') + '&order=market_cap_desc&per_page=250&page=1&sparkline=false',
          300,
        )
      : [];
    const rwaMarketById = new Map<string, MarketCoin>(
      (Array.isArray(rwaMarketData) ? rwaMarketData : []).map(coin => [coin.id || '', coin] as [string, MarketCoin]),
    );

    const combined = new Map<string, Record<string, unknown>>();
    for (const asset of tokenAssets) combined.set(asset.mint, asset);
    for (const [mint, item] of rwaCandidates) {
      const market = rwaMarketById.get(item.token.id || '');
      if (combined.has(mint)) continue;
      combined.set(mint, {
        id: item.token.id as string,
        rwaId: item.rwaId,
        underlyingName: item.rwaName,
        name: item.token.name || item.rwaName,
        symbol: (item.token.symbol || '').toUpperCase(),
        image: market?.image || item.rwa.image?.small || item.rwa.image?.thumb || null,
        mint,
        issuer: item.token.issuer_details?.name || 'Issuer not supplied',
        issuerId: item.token.issuer_details?.id || null,
        assetType: item.assetType,
        categories: [item.assetType],
        priceUsd: Number(market?.current_price || 0),
        marketCapUsd: Number(market?.market_cap || 0),
        volume24hUsd: Number(market?.total_volume || 0),
        change24hPct: Number(market?.price_change_percentage_24h || 0),
        source: 'CoinGecko RWA token platform mapping',
      });
    }

    const assets = [...combined.values()];
    return NextResponse.json({
      source: 'CoinGecko Solana ecosystem markets + Solana platform mappings + RWA issuer mappings',
      fetchedAt: new Date().toISOString(),
      solanaEcosystemCandidates: uniqueSolanaMarkets.length,
      solanaMarketPagesFetched: solanaMarketPages.length,
      rwaCandidatesChecked: candidates.length,
      solanaTokenCount: tokenAssets.length,
      solanaAssetCount: assets.length,
      assets,
      message: assets.length ? '' : 'CoinGecko did not return Solana ecosystem assets with explicit Solana contract addresses.',
      limitations: 'The token catalogue covers up to five CoinGecko Solana ecosystem market pages (up to 1,250 ranked candidates) with explicit Solana platform mappings, plus a bounded top-20 tokenized-RWA sample. Coverage depends on CoinGecko categorisation and platform metadata; it cannot guarantee every Solana mint or every exchange listing. Exchange support and Solana deposit/withdrawal availability must be checked separately.',
    }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200' } });
  } catch (error) { logError('assets', error); 
    const status = (error as Error & { status?: number }).status;
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'CoinGecko Solana asset discovery timed out. Please retry shortly.'
      : error instanceof Error ? error.message : 'Could not discover Solana assets.';
    return NextResponse.json({ error: message }, { status: status === 429 ? 503 : 502 });
  }
}

import { NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { getSolanaContractAddress } from '@/lib/rwa-platform';

export const runtime = 'nodejs';
export const revalidate = 3600;

type RwaMarket = {
  id?: string; name?: string; symbol?: string; asset_type?: 'stock' | 'etf' | 'commodity';
  image?: { small?: string; thumb?: string };
  tokenized_market_data?: { market_cap?: number | null; total_volume?: number | null };
};
type RwaToken = {
  id?: string; name?: string; symbol?: string;
  platforms?: Record<string, string>;
  detail_platforms?: Record<string, { contract_address?: string | null } | undefined>;
  issuer_details?: { id?: string; name?: string };
};
type RwaDetails = { id?: string; name?: string; asset_type?: 'stock' | 'etf' | 'commodity'; tokens?: RwaToken[] };
type MarketCoin = {
  id?: string; current_price?: number; market_cap?: number; total_volume?: number;
  price_change_percentage_24h?: number; image?: string;
};

async function coinGeckoJson<T>(path: string, revalidateSeconds = 3600): Promise<T> {
  const response = await fetch(coinGeckoUrl(path), {
    headers: coinGeckoHeaders(),
    next: { revalidate: revalidateSeconds },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const error = new Error('CoinGecko tokenized-asset discovery is temporarily unavailable.') as Error & { status?: number };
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
    // CoinGecko's RWA markets endpoint returns tokenized RWAs only by default.
    const marketRows = await coinGeckoJson<RwaMarket[]>(
      '/rwas/markets?order=market_cap_desc&per_page=250&page=1&price_change_percentage=24h',
      3600,
    );
    const candidates = (Array.isArray(marketRows) ? marketRows : [])
      .filter(asset => Boolean(asset.id))
      .slice(0, 20);

    // Resolve the issuer-specific token contracts for a bounded set of the largest RWAs.
    const details = await mapLimit(candidates, 3, async asset => {
      const id = encodeURIComponent(asset.id as string);
      return coinGeckoJson<RwaDetails>('/rwas/' + id + '?tokens=true', 3600);
    });

    const tokenCandidates = new Map<string, {
      token: RwaToken; rwa: RwaMarket; rwaId: string; rwaName: string; assetType: string;
    }>();
    for (let index = 0; index < details.length; index++) {
      const detail = details[index];
      const market = candidates[index];
      if (!detail || !market) continue;
      for (const token of detail.tokens || []) {
        const mint = getSolanaContractAddress(token);
        if (!mint || !token.id) continue;
        const key = mint;
        if (!tokenCandidates.has(key)) {
          tokenCandidates.set(key, {
            token,
            rwa: market,
            rwaId: detail.id || market.id || '',
            rwaName: detail.name || market.name || token.name || 'Tokenized asset',
            assetType: detail.asset_type || market.asset_type || 'rwa',
          });
        }
      }
    }

    const tokenIds = [...new Set([...tokenCandidates.values()].map(item => item.token.id as string))];
    const marketData = tokenIds.length
      ? await coinGeckoJson<MarketCoin[]>(
          '/coins/markets?vs_currency=usd&ids=' + tokenIds.map(encodeURIComponent).join(',') + '&order=market_cap_desc&per_page=250&page=1&sparkline=false',
          300,
        )
      : [];
    const marketById = new Map<string, MarketCoin>((Array.isArray(marketData) ? marketData : []).map(coin => [coin.id || '', coin] as [string, MarketCoin]));

    const seenMints = new Set<string>();
    const assets = [...tokenCandidates.entries()].flatMap(([mintKey, item]) => {
      const mint = getSolanaContractAddress(item.token);
      if (!mint || seenMints.has(mintKey)) return [];
      seenMints.add(mintKey);
      const market = marketById.get(item.token.id || '');
      return [{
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
      }];
    });

    return NextResponse.json({
      source: 'CoinGecko RWA markets + issuer token platform mappings',
      fetchedAt: new Date().toISOString(),
      rwaCandidatesChecked: candidates.length,
      solanaTokenCount: assets.length,
      assets,
      message: assets.length
        ? ''
        : 'No Solana token contracts were found in the first 20 highest-market-cap tokenized RWAs returned by CoinGecko.',
      limitations: 'This catalogue checks a bounded top-20 RWA market-cap sample per refresh to protect API quotas. It is not a complete list of all RWAs or Solana tokens. Use Solana token search for other indexed pools. Tokenized assets are not necessarily direct ownership of the underlying security.',
    }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200' } });
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'CoinGecko RWA discovery timed out. Please retry shortly.'
      : error instanceof Error ? error.message : 'Could not discover tokenized Solana assets.';
    return NextResponse.json({ error: message }, { status: status === 429 ? 503 : 502 });
  }
}

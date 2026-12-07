import { NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const revalidate = 600;

type Category = { category_id?: string; name?: string };
type MarketCoin = { id?: string; name?: string; symbol?: string; image?: string; current_price?: number; market_cap?: number; total_volume?: number; price_change_percentage_24h?: number };
type CoinDetails = { detail_platforms?: Record<string, { contract_address?: string }> };

async function coinGeckoJson<T>(path: string, revalidateSeconds = 600): Promise<T> {
  const response = await fetch(coinGeckoUrl(path), {
    headers: coinGeckoHeaders(),
    next: { revalidate: revalidateSeconds },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const error = new Error('CoinGecko asset discovery is temporarily unavailable.') as Error & { status?: number };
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

function classifyAsset(categoryIds: string[]): 'stock' | 'etf' | 'commodity' | 'rwa' {
  const value = categoryIds.join(' ').toLowerCase();
  if (/etf|exchange-traded/.test(value)) return 'etf';
  if (/commodity|gold|silver/.test(value)) return 'commodity';
  if (/stock|xstock|equity/.test(value)) return 'stock';
  return 'rwa';
}

export async function GET() {
  try {
    const categories = await coinGeckoJson<Category[]>('/coins/categories/list');
    const relevant = categories
      .filter(category => {
        const id = (category.category_id || '').toLowerCase();
        const name = (category.name || '').toLowerCase();
        return /tokenized.*(stock|etf|commodit|rwa|gold|silver)|xstocks|robinhood.*stock|ondo.*(stock|rwa)|stock.*token|rwa.*token/.test(id + ' ' + name);
      })
      .filter(category => Boolean(category.category_id))
      .sort((a, b) => {
        const priority = (category: Category) => {
          const value = ((category.category_id || '') + ' ' + (category.name || '')).toLowerCase();
          if (/xstocks|tokenized.*stock|robinhood.*stock/.test(value)) return 0;
          if (/tokenized.*etf|exchange-traded/.test(value)) return 1;
          if (/tokenized.*(commodit|gold|silver)/.test(value)) return 2;
          if (/ondo|rwa/.test(value)) return 3;
          return 4;
        };
        return priority(a) - priority(b);
      })
      .slice(0, 5);

    if (!relevant.length) {
      return NextResponse.json({
        source: 'CoinGecko',
        fetchedAt: new Date().toISOString(),
        assets: [],
        message: 'CoinGecko did not return tokenized-asset categories for this API plan or request.',
      }, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } });
    }

    const categorySettled = await Promise.allSettled(relevant.map(async category => {
      const id = encodeURIComponent(category.category_id as string);
      const coins = await coinGeckoJson<MarketCoin[]>(
        '/coins/markets?vs_currency=usd&category=' + id + '&order=volume_desc&per_page=100&page=1&sparkline=false',
      );
      return { category, coins: Array.isArray(coins) ? coins : [] };
    }));
    const categoryResults = categorySettled
      .filter((result): result is PromiseFulfilledResult<{ category: Category; coins: MarketCoin[] }> => result.status === 'fulfilled')
      .map(result => result.value);
    if (!categoryResults.length) {
      throw new Error('CoinGecko did not return any tokenized-asset market categories. Check API plan access and rate limits.');
    }

    const candidates = new Map<string, { coin: MarketCoin; categoryIds: string[]; categoryNames: string[] }>();
    for (const result of categoryResults) {
      for (const coin of result.coins) {
        if (!coin.id) continue;
        const current = candidates.get(coin.id) || { coin, categoryIds: [], categoryNames: [] };
        current.categoryIds.push(result.category.category_id as string);
        if (result.category.name) current.categoryNames.push(result.category.name);
        if ((coin.total_volume || 0) > (current.coin.total_volume || 0)) current.coin = coin;
        candidates.set(coin.id, current);
      }
    }

    // Bound detail lookups to protect API quotas. Candidates are ordered by reported 24h volume.
    const selected = [...candidates.values()]
      .sort((a, b) => (b.coin.total_volume || 0) - (a.coin.total_volume || 0))
      .slice(0, 20);

    const resolved = await mapLimit(selected, 3, async candidate => {
      const id = encodeURIComponent(candidate.coin.id as string);
      const details = await coinGeckoJson<CoinDetails>(
        '/coins/' + id + '?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false',
        3600,
      );
      const mint = details.detail_platforms?.solana?.contract_address?.trim();
      if (!mint) return null;
      return {
        id: candidate.coin.id,
        name: candidate.coin.name || candidate.coin.id,
        symbol: (candidate.coin.symbol || '').toUpperCase(),
        image: candidate.coin.image || null,
        mint,
        assetType: classifyAsset(candidate.categoryIds),
        categories: [...new Set(candidate.categoryNames)],
        priceUsd: Number(candidate.coin.current_price || 0),
        marketCapUsd: Number(candidate.coin.market_cap || 0),
        volume24hUsd: Number(candidate.coin.total_volume || 0),
        change24hPct: Number(candidate.coin.price_change_percentage_24h || 0),
        source: 'CoinGecko coin metadata',
      };
    });

    const seenMints = new Set<string>();
    const assets = resolved.filter((asset): asset is NonNullable<typeof asset> => {
      if (!asset || seenMints.has(asset.mint)) return false;
      seenMints.add(asset.mint);
      return true;
    });

    return NextResponse.json({
      source: 'CoinGecko categories + Solana contract metadata',
      fetchedAt: new Date().toISOString(),
      categoryCount: relevant.length,
      candidateCount: candidates.size,
      checkedCount: selected.length,
      assets,
      message: assets.length
        ? 'Only assets with a CoinGecko-verified Solana contract address are shown.'
        : 'No Solana contract addresses were found in the tokenized-asset candidates returned by CoinGecko.',
      limitations: 'This catalogue covers CoinGecko-indexed tokenized assets and is not a complete list of every Solana token. Tokenized assets are distinct from direct ownership of the underlying stock or fund.',
    }, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } });
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'CoinGecko asset discovery timed out. Please retry shortly.'
      : error instanceof Error ? error.message : 'Could not discover tokenized assets.';
    return NextResponse.json({ error: message }, { status: status === 429 ? 503 : 502 });
  }
}

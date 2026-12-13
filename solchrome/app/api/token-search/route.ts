import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { getSolanaContractAddress } from '@/lib/rwa-platform';

export const runtime = 'nodejs';
export const revalidate = 60;

type TokenResource = {
  id?: string;
  attributes?: { address?: string; name?: string; symbol?: string; coingecko_coin_id?: string | null };
};
type PoolResource = {
  relationships?: { base_token?: { data?: { id?: string } }; quote_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
  attributes?: {
    name?: string; address?: string; base_token_price_usd?: string | null; quote_token_price_usd?: string | null;
    reserve_in_usd?: string | null; volume_usd?: { h24?: string | null };
    pool_created_at?: string | null; price_change_percentage?: { h24?: string | null };
  };
};
type SearchResponse = { data?: PoolResource[]; included?: TokenResource[] };
type RwaSearchResponse = { rwas?: { id?: string; name?: string; symbol?: string; asset_type?: string }[] };
type RwaToken = {
  id?: string; name?: string; symbol?: string; platforms?: Record<string, string>;
  detail_platforms?: Record<string, { contract_address?: string | null } | undefined>;
  issuer_details?: { id?: string; name?: string };
};
type RwaDetails = {
  id?: string; name?: string; asset_type?: string; image?: { small?: string; thumb?: string };
  tokens?: RwaToken[];
};
type MarketCoin = { id?: string; current_price?: number; total_volume?: number };

function numeric(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function getJson<T>(path: string, revalidateSeconds = 300): Promise<T> {
  const response = await fetch(coinGeckoUrl(path), {
    headers: coinGeckoHeaders(),
    next: { revalidate: revalidateSeconds },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('CoinGecko lookup unavailable.');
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

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get('q') || '').trim();
  if (query.length < 2 || query.length > 100) {
    return NextResponse.json({ error: 'Enter at least 2 characters or a full Solana mint address.' }, { status: 400 });
  }

  let pools: Array<Record<string, unknown>> = [];
  let rwaTokens: Array<Record<string, unknown>> = [];
  let poolError = '';
  let rwaError = '';

  const poolParams = new URLSearchParams({ query, network: 'solana', include: 'base_token,quote_token,dex', page: '1' });
  try {
    const payload = await getJson<SearchResponse>('/onchain/search/pools?' + poolParams.toString(), 60);
    const included = new Map<string, TokenResource>((payload.included || []).map(item => [item.id || '', item] as [string, TokenResource]));
    const seen = new Set<string>();
    const term = query.toLowerCase();
    pools = (payload.data || []).flatMap(pool => {
      const base = included.get(pool.relationships?.base_token?.data?.id || '');
      const quote = included.get(pool.relationships?.quote_token?.data?.id || '');
      const attributes = pool.attributes || {};
      const dex = (pool.relationships?.dex?.data?.id || '').replace(/^solana_/, '');
      return [
        { token: base, price: attributes.base_token_price_usd },
        { token: quote, price: attributes.quote_token_price_usd },
      ].flatMap(candidate => {
        const token = candidate.token;
        const address = token?.attributes?.address?.trim() || '';
        const name = token?.attributes?.name || 'Unknown token';
        const symbol = (token?.attributes?.symbol || '').toUpperCase();
        const matches = address.toLowerCase().includes(term)
          || name.toLowerCase().includes(term) || symbol.toLowerCase().includes(term);
        if (!address || !matches || seen.has(address)) return [];
        seen.add(address);
        return [{
          mint: address, name, symbol,
          coingeckoId: token?.attributes?.coingecko_coin_id || null,
          poolAddress: attributes.address || '', poolName: attributes.name || '', dex,
          priceUsd: numeric(candidate.price), liquidityUsd: numeric(attributes.reserve_in_usd),
          volume24hUsd: numeric(attributes.volume_usd?.h24),
          change24hPct: numeric(attributes.price_change_percentage?.h24),
          quoteSymbol: quote?.attributes?.symbol || '',
          poolCreatedAt: attributes.pool_created_at || null,
        }];
      });
    });
  } catch (error) {
    logError('token-search', error, { part: 'poolError' });
    poolError = 'Solana on-chain pool search is unavailable for the configured CoinGecko plan or request.';
  }

  // Search the underlying RWA separately so a company name can find all issuer tokens.
  try {
    const search = await getJson<RwaSearchResponse>('/search?query=' + encodeURIComponent(query), 300);
    const rwaMatches = (search.rwas || []).filter(item => item.id).slice(0, 5);
    const details = await mapLimit(rwaMatches, 2, item =>
      getJson<RwaDetails>('/rwas/' + encodeURIComponent(item.id as string) + '?tokens=true', 3600),
    );
    const found = new Map<string, {
      token: RwaToken; rwaId: string; underlyingName: string; assetType: string; image: string | null;
    }>();
    for (let index = 0; index < details.length; index++) {
      const detail = details[index];
      if (!detail) continue;
      for (const token of detail.tokens || []) {
        const mint = getSolanaContractAddress(token);
        if (!mint || !token.id || found.has(mint)) continue;
        found.set(mint, {
          token, rwaId: detail.id || rwaMatches[index]?.id || '',
          underlyingName: detail.name || rwaMatches[index]?.name || 'Real-world asset',
          assetType: detail.asset_type || rwaMatches[index]?.asset_type || 'rwa',
          image: detail.image?.small || detail.image?.thumb || null,
        });
      }
    }
    const ids = [...new Set([...found.values()].map(item => item.token.id as string))];
    const marketData = ids.length
      ? await getJson<MarketCoin[]>('/coins/markets?vs_currency=usd&ids=' + ids.map(encodeURIComponent).join(',') + '&per_page=250&page=1&sparkline=false', 300)
      : [];
    const byId = new Map<string, MarketCoin>((Array.isArray(marketData) ? marketData : []).map(item => [item.id || '', item] as [string, MarketCoin]));
    rwaTokens = [...found.entries()].map(([mint, item]) => {
      const market = byId.get(item.token.id || '');
      return {
        mint,
        name: item.token.name || item.underlyingName,
        symbol: (item.token.symbol || '').toUpperCase(),
        coingeckoId: item.token.id as string,
        rwaId: item.rwaId,
        underlyingName: item.underlyingName,
        issuer: item.token.issuer_details?.name || 'Issuer not supplied',
        assetType: item.assetType,
        image: item.image,
        priceUsd: numeric(market?.current_price),
        volume24hUsd: numeric(market?.total_volume),
      };
    });
  } catch (error) {
    logError('token-search', error, { part: 'rwaError' });
    rwaError = 'Underlying RWA search is unavailable; indexed Solana pool results may still be shown.';
  }

  return NextResponse.json({
    query, network: 'solana',
    source: 'CoinGecko Search + RWA + Onchain / GeckoTerminal',
    fetchedAt: new Date().toISOString(),
    pools, rwaTokens,
    message: pools.length || rwaTokens.length ? '' : 'No matching Solana pools or Solana tokenized-RWA contracts were found.',
    warnings: [poolError, rwaError].filter(Boolean),
    limitation: 'Results cover CoinGecko-indexed RWAs and Solana liquidity pools. They are not a complete registry of every Solana token mint.',
  }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
}

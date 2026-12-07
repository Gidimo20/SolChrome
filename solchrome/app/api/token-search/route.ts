import { NextRequest, NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const revalidate = 60;

type TokenResource = {
  id?: string;
  attributes?: { address?: string; name?: string; symbol?: string; coingecko_coin_id?: string | null };
};
type PoolResource = {
  id?: string;
  relationships?: { base_token?: { data?: { id?: string } }; quote_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
  attributes?: {
    name?: string; address?: string; base_token_price_usd?: string | null;
    quote_token_price_usd?: string | null; reserve_in_usd?: string | null; volume_usd?: { h24?: string | null };
    pool_created_at?: string | null; price_change_percentage?: { h24?: string | null };
  };
};
type SearchResponse = { data?: PoolResource[]; included?: TokenResource[] };

function numeric(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get('q') || '').trim();
  if (query.length < 2 || query.length > 100) {
    return NextResponse.json({ error: 'Enter at least 2 characters or a full Solana mint address.' }, { status: 400 });
  }

  try {
    const params = new URLSearchParams({ query, network: 'solana', include: 'base_token,quote_token,dex', page: '1' });
    const response = await fetch(coinGeckoUrl('/onchain/search/pools?' + params.toString()), {
      headers: coinGeckoHeaders(),
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const status = response.status;
      return NextResponse.json({
        error: status === 401 || status === 403
          ? 'Solana on-chain search is not enabled for the configured CoinGecko API plan or key.'
          : status === 429
            ? 'CoinGecko rate limit reached. Wait briefly and try again.'
            : 'CoinGecko Solana token search is temporarily unavailable.',
      }, { status: status === 429 ? 503 : status === 401 || status === 403 ? 503 : 502 });
    }

    const payload = await response.json() as SearchResponse;
    const included = new Map((payload.included || []).map(item => [item.id || '', item]));
    const seen = new Set<string>();
    const term = query.toLowerCase();
    const pools = (payload.data || []).flatMap(pool => {
      const baseId = pool.relationships?.base_token?.data?.id || '';
      const quoteId = pool.relationships?.quote_token?.data?.id || '';
      const base = included.get(baseId);
      const quote = included.get(quoteId);
      const attributes = pool.attributes || {};
      const dex = (pool.relationships?.dex?.data?.id || '').replace(/^.*_/, '');
      const candidates = [
        { token: base, price: attributes.base_token_price_usd },
        { token: quote, price: attributes.quote_token_price_usd },
      ];
      return candidates.flatMap(candidate => {
        const token = candidate.token;
        const address = token?.attributes?.address?.trim() || '';
        const name = token?.attributes?.name || 'Unknown token';
        const symbol = (token?.attributes?.symbol || '').toUpperCase();
        const matches = address.toLowerCase().includes(term)
          || name.toLowerCase().includes(term)
          || symbol.toLowerCase().includes(term);
        if (!address || !matches || seen.has(address.toLowerCase())) return [];
        seen.add(address.toLowerCase());
        return [{
          mint: address,
          name,
          symbol,
          coingeckoId: token?.attributes?.coingecko_coin_id || null,
          poolAddress: attributes.address || '',
          poolName: attributes.name || '',
          dex,
          priceUsd: numeric(candidate.price),
          liquidityUsd: numeric(attributes.reserve_in_usd),
          volume24hUsd: numeric(attributes.volume_usd?.h24),
          change24hPct: numeric(attributes.price_change_percentage?.h24),
          quoteSymbol: quote?.attributes?.symbol || '',
          poolCreatedAt: attributes.pool_created_at || null,
        }];
      });
    });

    return NextResponse.json({
      query,
      network: 'solana',
      source: 'CoinGecko Onchain / GeckoTerminal',
      fetchedAt: new Date().toISOString(),
      pools,
      message: pools.length ? '' : 'No matching Solana liquidity pools were found for this search.',
      limitation: 'Search results are indexed pools, not every token mint on Solana. A token needs an indexed pool to appear here.',
    }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'CoinGecko Solana search timed out. Please try again.'
      : 'Could not complete the Solana token search.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

// Solana DEX pools for one token, from CoinGecko's on-chain index.
import { numeric, type DexReference } from './arbitrage';
import { coinGeckoHeaders, coinGeckoUrl } from './coingecko';

type TokenResource = { id?: string; attributes?: { address?: string; symbol?: string } };
type PoolResource = {
  relationships?: { base_token?: { data?: { id?: string } }; quote_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
  attributes?: {
    address?: string; base_token_price_usd?: string | null; quote_token_price_usd?: string | null;
    reserve_in_usd?: string | null; volume_usd?: { h24?: string | null };
  };
};
type PoolResponse = { data?: PoolResource[]; included?: TokenResource[] };

// The most liquid pool on each DEX, deepest first.
export async function getDexPools(mint: string): Promise<DexReference[]> {
  const params = new URLSearchParams({ include: 'base_token,quote_token,dex', page: '1' });
  const response = await fetch(
    coinGeckoUrl('/onchain/networks/solana/tokens/' + encodeURIComponent(mint) + '/pools?' + params.toString()),
    { headers: coinGeckoHeaders(), next: { revalidate: 30 }, signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok) throw new Error('CoinGecko Solana pool data is unavailable.');
  const payload = await response.json() as PoolResponse;
  const included = new Map<string, TokenResource>((payload.included || []).map(item => [item.id || '', item] as [string, TokenResource]));
  const byDex = new Map<string, DexReference>();

  for (const pool of payload.data || []) {
    const attributes = pool.attributes || {};
    const base = included.get(pool.relationships?.base_token?.data?.id || '');
    const quote = included.get(pool.relationships?.quote_token?.data?.id || '');
    const baseIsToken = (base?.attributes?.address || '') === mint;
    const quoteIsToken = (quote?.attributes?.address || '') === mint;
    if (!baseIsToken && !quoteIsToken) continue;
    const dex = (pool.relationships?.dex?.data?.id || '').replace(/^solana_/, '');
    const poolAddress = attributes.address || '';
    const priceUsd = numeric(baseIsToken ? attributes.base_token_price_usd : attributes.quote_token_price_usd);
    const liquidityUsd = numeric(attributes.reserve_in_usd);
    if (!dex || !poolAddress || priceUsd <= 0 || liquidityUsd <= 0) continue;
    const item = {
      exchange: dex,
      pair: [base?.attributes?.symbol, quote?.attributes?.symbol].filter(Boolean).join('/'),
      priceUsd,
      liquidityUsd,
      volume24hUsd: numeric(attributes.volume_usd?.h24),
      poolUrl: 'https://www.geckoterminal.com/solana/pools/' + poolAddress,
    };
    const previous = byDex.get(dex);
    if (!previous || item.liquidityUsd > previous.liquidityUsd) byDex.set(dex, item);
  }
  return [...byDex.values()].sort((a, b) => b.liquidityUsd - a.liquidityUsd);
}

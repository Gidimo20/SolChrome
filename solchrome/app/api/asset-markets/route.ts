import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const revalidate = 60;

type Ticker = {
  base?: string; target?: string; trade_url?: string | null;
  trust_score?: string | null; bid_ask_spread_percentage?: number | null; timestamp?: string | null;
  converted_last?: { usd?: number }; converted_volume?: { usd?: number };
  market?: { identifier?: string; name?: string };
};
type TickerResponse = { tickers?: Ticker[] };
type TokenResource = { id?: string; attributes?: { address?: string; symbol?: string } };
type PoolResource = {
  relationships?: { base_token?: { data?: { id?: string } }; quote_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
  attributes?: {
    address?: string; name?: string; base_token_price_usd?: string | null; quote_token_price_usd?: string | null;
    reserve_in_usd?: string | null; volume_usd?: { h24?: string | null };
  };
};
type PoolResponse = { data?: PoolResource[]; included?: TokenResource[] };
type DexReference = {
  exchange: string; pair: string; priceUsd: number; liquidityUsd: number;
  volume24hUsd: number; poolUrl: string;
};
type CexMarket = {
  exchange: string; exchangeId: string; pair: string; baseAsset: string; targetAsset: string; priceUsd: number;
  volume24hUsd: number; bidAskSpreadPct: number; trustScore: string;
  lastTradeAt: string | null; tradeUrl: string | null;
};

const SUPPORTED_EXCHANGES = new Set(['binance', 'okx', 'bybit', 'gdax']);
const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

async function getDexReference(mint: string): Promise<DexReference[]> {
  const params = new URLSearchParams({ include: 'base_token,quote_token,dex', page: '1' });
  const response = await fetch(
    coinGeckoUrl('/onchain/networks/solana/tokens/' + encodeURIComponent(mint) + '/pools?' + params.toString()),
    { headers: coinGeckoHeaders(), next: { revalidate: 60 }, signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok) throw new Error('CoinGecko Solana pool data is unavailable.');
  const payload = await response.json() as PoolResponse;
  const included = new Map<string, TokenResource>((payload.included || []).map(item => [item.id || '', item] as [string, TokenResource]));
  const byDex = new Map<string, DexReference>();

  for (const pool of payload.data || []) {
    const attributes = pool.attributes || {};
    const base = included.get(pool.relationships?.base_token?.data?.id || '');
    const quote = included.get(pool.relationships?.quote_token?.data?.id || '');
    const baseIsToken = (base?.attributes?.address || '').toLowerCase() === mint.toLowerCase();
    const quoteIsToken = (quote?.attributes?.address || '').toLowerCase() === mint.toLowerCase();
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

async function getCexMarkets(coinId: string): Promise<CexMarket[]> {
  const params = new URLSearchParams({
    order: 'volume_desc', page: '1', depth: 'true',
    exchange_ids: 'binance,okx,bybit,gdax',
  });
  const response = await fetch(
    coinGeckoUrl('/coins/' + encodeURIComponent(coinId) + '/tickers?' + params.toString()),
    { headers: coinGeckoHeaders(), next: { revalidate: 60 }, signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok) throw new Error(response.status === 429
    ? 'CoinGecko rate limit reached for exchange tickers.'
    : 'Exchange ticker data is unavailable for this CoinGecko asset.');
  const payload = await response.json() as TickerResponse;
  return (payload.tickers || [])
    .filter(ticker => SUPPORTED_EXCHANGES.has((ticker.market?.identifier || '').toLowerCase()))
    .map(ticker => ({
      exchange: ticker.market?.name || ticker.market?.identifier || 'Exchange',
      exchangeId: (ticker.market?.identifier || '').toLowerCase(),
      pair: [ticker.base, ticker.target].filter(Boolean).join('/'),
      baseAsset: ticker.base || '',
      targetAsset: ticker.target || '',
      priceUsd: numeric(ticker.converted_last?.usd),
      volume24hUsd: numeric(ticker.converted_volume?.usd),
      bidAskSpreadPct: numeric(ticker.bid_ask_spread_percentage),
      trustScore: ticker.trust_score || 'unknown',
      lastTradeAt: ticker.timestamp || null,
      tradeUrl: ticker.trade_url || null,
    }))
    .filter(ticker => ticker.priceUsd > 0)
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd);
}

export async function GET(request: NextRequest) {
  const coinId = (request.nextUrl.searchParams.get('coinId') || '').trim();
  const mint = (request.nextUrl.searchParams.get('mint') || '').trim();
  if (!/^[a-z0-9-]{1,100}$/i.test(coinId)) {
    return NextResponse.json({ error: 'A valid CoinGecko coin ID is required.' }, { status: 400 });
  }
  if (mint) {
    try { new PublicKey(mint); }
    catch { return NextResponse.json({ error: 'A valid Solana mint address is required.' }, { status: 400 }); }
  }

  const [cexResult, dexResult] = await Promise.allSettled([
    getCexMarkets(coinId),
    mint ? getDexReference(mint) : Promise.resolve([] as DexReference[]),
  ]);
  const markets = cexResult.status === 'fulfilled' ? cexResult.value : [];
  const dexMarkets = dexResult.status === 'fulfilled' ? dexResult.value : [];
  const warnings = [
    cexResult.status === 'rejected' ? 'Centralized-exchange tickers could not be loaded for this asset.' : '',
    mint && dexResult.status === 'rejected' ? 'Solana DEX pool data could not be loaded from CoinGecko.' : '',
  ].filter(Boolean);

  const deepestDex = dexMarkets.find(market => market.liquidityUsd >= 10000 && market.volume24hUsd >= 1000);
  const crossVenue = deepestDex
    ? markets
      .filter(market => market.volume24hUsd >= 1000)
      .map(market => {
        const cexIsHigher = market.priceUsd > deepestDex.priceUsd;
        const buyPriceUsd = Math.min(market.priceUsd, deepestDex.priceUsd);
        const sellPriceUsd = Math.max(market.priceUsd, deepestDex.priceUsd);
        return {
          buyVenue: cexIsHigher ? 'Solana DEX · ' + deepestDex.exchange : market.exchange,
          sellVenue: cexIsHigher ? market.exchange : 'Solana DEX · ' + deepestDex.exchange,
          buyPriceUsd, sellPriceUsd,
          grossSpreadUsdPerToken: sellPriceUsd - buyPriceUsd,
          grossSpreadPct: buyPriceUsd > 0 ? ((sellPriceUsd - buyPriceUsd) / buyPriceUsd) * 100 : 0,
          dexLiquidityUsd: deepestDex.liquidityUsd,
          dexVolume24hUsd: deepestDex.volume24hUsd,
          cexVolume24hUsd: market.volume24hUsd,
          cexTrustScore: market.trustScore,
          classification: 'INDICATIVE_LAST_TRADE_SPREAD',
        };
      })
      .filter(item => item.grossSpreadPct > 0)
      .sort((a, b) => b.grossSpreadPct - a.grossSpreadPct)[0] || null
    : null;

  return NextResponse.json({
    coinId, mint: mint || null,
    source: 'CoinGecko exchange tickers + CoinGecko Onchain pools',
    fetchedAt: new Date().toISOString(),
    markets, dexMarkets, crossVenue, warnings,
    message: markets.length ? '' : 'No supported centralized-exchange tickers were returned for this asset.',
    limitation: 'Cross-venue spreads compare indexed last-traded prices only. They are not executable quotes or net profit and exclude fees, slippage, order-book depth, transfer costs, deposit/withdrawal availability and token restrictions. CEX tickers are linked to the CoinGecko coin ID; verify the exact asset and network before any transfer.',
  }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
}

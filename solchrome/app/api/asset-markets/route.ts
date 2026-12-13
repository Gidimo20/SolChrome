import { NextRequest, NextResponse } from 'next/server';
import { isSolanaAddress } from '@/lib/solana';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import {
  getDexCexEstimate, getDexDexSpreads, MAX_PLAUSIBLE_SPREAD_PCT, getExecutionEstimate, isNearReference, isUsableTicker, medianPrice, numeric,
  resolveFeeBps, selectBookMarkets, summarizeBook, SUPPORTED_QUOTES, tickerCoinId,
  type CexMarket, type DexReference, type JupiterQuote, type OrderBook,
} from '@/lib/arbitrage';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const revalidate = 60;

type Ticker = {
  base?: string; target?: string; trade_url?: string | null;
  coin_id?: string; is_stale?: boolean; is_anomaly?: boolean;
  trust_score?: string | null; bid_ask_spread_percentage?: number | null; timestamp?: string | null;
  converted_last?: { usd?: number }; converted_volume?: { usd?: number };
  market?: { identifier?: string; name?: string };
};
type TickerResponse = { tickers?: Ticker[] };
type TokenResource = { id?: string; attributes?: { address?: string; symbol?: string; decimals?: number } };
type PoolResource = {
  relationships?: { base_token?: { data?: { id?: string } }; quote_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
  attributes?: {
    address?: string; name?: string; base_token_price_usd?: string | null; quote_token_price_usd?: string | null;
    reserve_in_usd?: string | null; volume_usd?: { h24?: string | null };
  };
};
type PoolResponse = { data?: PoolResource[]; included?: TokenResource[] };
const SUPPORTED_EXCHANGES = new Set(['binance', 'okx', 'bybit', 'gdax', 'gate', 'kucoin', 'mexc', 'bitget', 'huobi', 'bitstamp', 'kraken']);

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

async function getCexMarkets(coinId: string): Promise<CexMarket[]> {
  const params = new URLSearchParams({
    order: 'volume_desc', page: '1', depth: 'true',
    exchange_ids: 'binance,okx,bybit,gdax,gate,kucoin,mexc,bitget,huobi,bitstamp,kraken',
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
      trustScore: ticker.trust_score || '',
      coinId: ticker.coin_id || '',
      isStale: Boolean(ticker.is_stale),
      isAnomaly: Boolean(ticker.is_anomaly),
      lastTradeAt: ticker.timestamp || null,
      tradeUrl: ticker.trade_url || null,
    }))
    // Tickers where this coin is only the quote currency carry the other coin's price.
    .filter(ticker => ticker.priceUsd > 0 && ticker.coinId === coinId)
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd);
}

type RawBook = { bids?: unknown[][]; asks?: unknown[][]; data?: Array<{ bids?: unknown[][]; asks?: unknown[][] }>; result?: { b?: unknown[][]; a?: unknown[][] } };

async function fetchOrderBook(market: CexMarket): Promise<OrderBook | null> {
  const base = market.baseAsset.toUpperCase().replace(/^\$/, '');
  const quote = market.targetAsset.toUpperCase();
  if (!/^[A-Z0-9]{2,20}$/.test(base) || !/^[A-Z0-9]{2,20}$/.test(quote)) return null;
  if (!SUPPORTED_QUOTES.has(quote)) return null;
  let url = '';
  if (market.exchangeId === 'binance') {
    url = 'https://data-api.binance.vision/api/v3/depth?symbol=' + base + quote + '&limit=50';
  } else if (market.exchangeId === 'okx') {
    url = 'https://www.okx.com/api/v5/market/books?instId=' + base + '-' + quote + '&sz=50';
  } else if (market.exchangeId === 'bybit') {
    url = 'https://api.bybit.com/v5/market/orderbook?category=spot&symbol=' + base + quote + '&limit=50';
  } else if (market.exchangeId === 'gdax') {
    url = 'https://api.exchange.coinbase.com/products/' + base + '-' + quote + '/book?level=2';
  } else if (market.exchangeId === 'gate') {
    url = 'https://api.gateio.ws/api/v4/spot/order_book?currency_pair=' + base + '_' + quote + '&limit=50';
  } else if (market.exchangeId === 'kucoin') {
    url = 'https://api.kucoin.com/api/v1/market/orderbook/level2_20?symbol=' + base + '-' + quote;
  } else if (market.exchangeId === 'mexc') {
    url = 'https://api.mexc.com/api/v3/depth?symbol=' + base + quote + '&limit=50';
  } else if (market.exchangeId === 'bitget') {
    url = 'https://api.bitget.com/api/v2/spot/market/orderbook?symbol=' + base + quote + '&type=step0&limit=50';
  } else if (market.exchangeId === 'huobi') {
    url = 'https://api.huobi.pro/market/depth?symbol=' + (base + quote).toLowerCase() + '&type=step0';
  } else if (market.exchangeId === 'bitstamp') {
    url = 'https://www.bitstamp.net/api/v2/order_book/' + (base + quote).toLowerCase() + '/';
  } else if (market.exchangeId === 'kraken') {
    const krakenBase = base === 'BTC' ? 'XBT' : base;
    const krakenPair = krakenBase + quote;
    url = 'https://api.kraken.com/0/public/Depth?pair=' + encodeURIComponent(krakenPair) + '&count=50';
  } else return null;

  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json', 'User-Agent': 'SolChrome/1.0 market-data' },
      // Never cached: a stale book compared with a live quote shows profit that does not exist.
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const payload = await response.json() as RawBook & { code?: string; retCode?: number; message?: string };
    if (market.exchangeId === 'okx') {
      if (payload.code !== '0' || !payload.data?.[0]) return null;
      return summarizeBook(market, payload.data[0].bids || [], payload.data[0].asks || []);
    }
    if (market.exchangeId === 'bybit') {
      if (payload.retCode !== 0 || !payload.result) return null;
      return summarizeBook(market, payload.result.b || [], payload.result.a || []);
    }
    if (market.exchangeId === 'kucoin') {
      const kucoin = payload as unknown as { code?: string; data?: { bids?: unknown[][]; asks?: unknown[][] } };
      if (kucoin.code !== '200000' || !kucoin.data) return null;
      return summarizeBook(market, kucoin.data.bids || [], kucoin.data.asks || []);
    }
    if (market.exchangeId === 'bitget') {
      const bitget = payload as unknown as { code?: string; data?: { bids?: unknown[][]; asks?: unknown[][] } };
      if (bitget.code !== '00000' || !bitget.data) return null;
      return summarizeBook(market, bitget.data.bids || [], bitget.data.asks || []);
    }
    if (market.exchangeId === 'huobi') {
      const huobi = payload as unknown as { status?: string; tick?: { bids?: unknown[][]; asks?: unknown[][] } };
      if (huobi.status !== 'ok' || !huobi.tick) return null;
      return summarizeBook(market, huobi.tick.bids || [], huobi.tick.asks || []);
    }
    if (market.exchangeId === 'kraken') {
      const kraken = payload as unknown as { error?: string[]; result?: Record<string, { bids?: unknown[][]; asks?: unknown[][] }> };
      if ((kraken.error || []).length || !kraken.result) return null;
      const book = Object.values(kraken.result)[0];
      if (!book) return null;
      return summarizeBook(market, book.bids || [], book.asks || []);
    }
    return summarizeBook(market, payload.bids || [], payload.asks || []);
  } catch (error) {
    logError('order-book', error, { exchange: market.exchangeId, pair: market.pair });
    return null;
  }
}

async function getOrderBooks(markets: CexMarket[], coinId: string) {
  const fetched = (await Promise.all(selectBookMarkets(markets, coinId).map(fetchOrderBook)))
    .filter((item): item is OrderBook => item !== null);
  const reference = medianPrice(markets.filter(market => isUsableTicker(market, coinId)));
  const books = reference === null ? fetched : fetched.filter(book => isNearReference(book, reference));
  return { books, rejected: fetched.length - books.length };
}

async function getTokenDecimals(mint: string): Promise<number | null> {
  const response = await fetch(
    coinGeckoUrl('/onchain/networks/solana/tokens/' + encodeURIComponent(mint)),
    { headers: coinGeckoHeaders(), next: { revalidate: 300 }, signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok) return null;
  const payload = await response.json() as { data?: { attributes?: { decimals?: number | string } } };
  const decimals = Number(payload.data?.attributes?.decimals);
  return Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 ? decimals : null;
}

async function getJupiterQuote(inputMint: string, outputMint: string, amount: string): Promise<JupiterQuote | null> {
  const url = new URL('https://api.jup.ag/swap/v2/order');
  url.searchParams.set('inputMint', inputMint);
  url.searchParams.set('outputMint', outputMint);
  url.searchParams.set('amount', amount);
  const headers: Record<string, string> = { accept: 'application/json' };
  if (process.env.JUPITER_API_KEY) headers['x-api-key'] = process.env.JUPITER_API_KEY;
  const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) return null;
  const payload = await response.json() as JupiterQuote;
  if (!payload.outAmount || payload.errorCode || payload.errorMessage) return null;
  return payload;
}

async function estimateDexCex(mint: string, books: OrderBook[], tradeSizeUsd: number, feeBps: number) {
  if (!mint || !books.length) return { estimate: null, warning: '' };
  try {
    const decimals = await getTokenDecimals(mint);
    if (decimals === null) return { estimate: null, warning: 'DEX-to-CEX estimate skipped: CoinGecko Onchain did not return verified token decimals.' };
    return await getDexCexEstimate({ mint, books, tradeSizeUsd, decimals, feeBps, quote: getJupiterQuote });
  } catch (error) {
    logError('dex-cex-estimate', error, { mint });
    return { estimate: null, warning: 'Jupiter quote or CoinGecko token metadata was unavailable; DEX-to-CEX analysis was skipped.' };
  }
}

export async function GET(request: NextRequest) {
  const requestedCoinId = (request.nextUrl.searchParams.get('coinId') || '').trim();
  const mint = (request.nextUrl.searchParams.get('mint') || '').trim();
  const requestedSize = Number(request.nextUrl.searchParams.get('tradeSizeUsd') || 1000);
  const tradeSizeUsd = Number.isFinite(requestedSize) ? Math.min(100000, Math.max(10, requestedSize)) : 1000;
  if (!/^[a-z0-9-]{1,100}$/i.test(requestedCoinId)) {
    return NextResponse.json({ error: 'A valid CoinGecko coin ID is required.' }, { status: 400 });
  }
  if (mint) {
    if (!isSolanaAddress(mint)) return NextResponse.json({ error: 'A valid Solana mint address is required.' }, { status: 400 });
  }

  const feeBps = resolveFeeBps(request.nextUrl.searchParams.get('feeBps'));
  const coinId = tickerCoinId(requestedCoinId, mint);

  const [cexResult, dexResult] = await Promise.allSettled([
    getCexMarkets(coinId),
    mint ? getDexReference(mint) : Promise.resolve([] as DexReference[]),
  ]);
  const markets = cexResult.status === 'fulfilled' ? cexResult.value : [];
  const dexMarkets = dexResult.status === 'fulfilled' ? dexResult.value : [];
  const { books: orderBooks, rejected } = await getOrderBooks(markets, coinId);
  const executionEstimate = orderBooks.length >= 2 ? getExecutionEstimate(orderBooks, tradeSizeUsd, feeBps) : null;
  const dexCexResult = await estimateDexCex(mint, orderBooks, tradeSizeUsd, feeBps);
  const dexCexEstimate = dexCexResult.estimate;
  const dexDexSpreads = getDexDexSpreads(dexMarkets);
  if (cexResult.status === 'rejected') logError('cex-tickers', cexResult.reason, { coinId });
  if (dexResult.status === 'rejected') logError('dex-pools', dexResult.reason, { mint });

  let cexReason = '';
  if (cexResult.status === 'fulfilled' && !executionEstimate) {
    if (!markets.some(market => isUsableTicker(market, coinId))) cexReason = 'No fresh exchange listing was found for this exact token.';
    else if (!orderBooks.length) cexReason = 'No supported exchange returned a usable order book for this token.';
    else if (orderBooks.length < 2) cexReason = 'Only one order book is available, so exchanges cannot be compared.';
    else cexReason = 'No two exchanges quoting the same currency had enough depth for this trade size.';
  }
  const warnings = [
    cexReason,
    rejected ? rejected + ' order book(s) were ignored because their price is more than 10% from the market median.' : '',
    cexResult.status === 'rejected' ? 'Centralized-exchange tickers could not be loaded for this asset.' : '',
    mint && dexResult.status === 'rejected' ? 'Solana DEX pool data could not be loaded from CoinGecko.' : '',
    dexCexResult.warning,
  ].filter(Boolean);

  const eligibleDexMarkets = dexMarkets.filter(market =>
    market.liquidityUsd >= 10000 && market.volume24hUsd >= 1000,
  );
  const eligibleCexMarkets = markets.filter(market =>
    isUsableTicker(market, coinId),
  );
  const crossVenue = eligibleDexMarkets
    .flatMap(dex => eligibleCexMarkets.map(market => {
      const cexIsHigher = market.priceUsd > dex.priceUsd;
      const buyPriceUsd = Math.min(market.priceUsd, dex.priceUsd);
      const sellPriceUsd = Math.max(market.priceUsd, dex.priceUsd);
      return {
        buyVenue: cexIsHigher ? 'Solana DEX · ' + dex.exchange : market.exchange,
        sellVenue: cexIsHigher ? market.exchange : 'Solana DEX · ' + dex.exchange,
        buyPriceUsd, sellPriceUsd,
        grossSpreadUsdPerToken: sellPriceUsd - buyPriceUsd,
        grossSpreadPct: buyPriceUsd > 0 ? ((sellPriceUsd - buyPriceUsd) / buyPriceUsd) * 100 : 0,
        dexLiquidityUsd: dex.liquidityUsd,
        dexVolume24hUsd: dex.volume24hUsd,
        cexVolume24hUsd: market.volume24hUsd,
        cexTrustScore: market.trustScore,
        classification: 'INDICATIVE_LAST_TRADE_SPREAD',
      };
    }))
    .filter(item => item.grossSpreadPct > 0 && item.grossSpreadPct <= MAX_PLAUSIBLE_SPREAD_PCT)
    .sort((a, b) => b.grossSpreadPct - a.grossSpreadPct)[0] || null;

  return NextResponse.json({
    coinId, mint: mint || null,
    source: 'CoinGecko exchange tickers + direct public exchange order books + CoinGecko Onchain pools',
    fetchedAt: new Date().toISOString(),
    markets, dexMarkets, orderBooks, crossVenue, executionEstimate, dexCexEstimate, dexDexSpreads, warnings,
    message: markets.length ? '' : 'No supported centralized-exchange tickers were returned for this asset.',
    limitation: 'The CoinGecko last-trade spread is indicative only. The order-book estimate simulates a buy across visible asks and a sell across visible bids for the selected USD notional, using the returned depth snapshot. It is not a guaranteed fill and excludes latency, exchange-specific fee tiers (one trading fee is assumed for all), deposit/withdrawal availability, transfer costs, network delays, taxes and token restrictions. Stablecoin quote assets are treated as USD-equivalent for this estimate. The optional Jupiter comparison uses CoinGecko Onchain token decimals and Jupiter route output amounts, then compares them with visible CEX book depth. Jupiter route output includes quoted swap-route price impact and route fees, but not wallet execution costs, priority fees, CEX fees unless configured, transfer costs, network delays or deposit/withdrawal restrictions. DEX-to-DEX pool price differences are indicative snapshots only; they do not represent isolated executable quotes from each DEX and exclude swap fees, route price impact, transaction fees and execution risk. Verify the exact asset and network before any transfer.',
    binanceNetworkCheck: Boolean(process.env.BINANCE_API_KEY && process.env.BINANCE_API_SECRET),
    // Never stored by the CDN either: an old estimate is worse than none.
  }, { headers: { 'Cache-Control': 'no-store' } });
}

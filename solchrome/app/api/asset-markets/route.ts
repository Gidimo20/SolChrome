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
type TokenResource = { id?: string; attributes?: { address?: string; symbol?: string; decimals?: number } };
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

const SUPPORTED_EXCHANGES = new Set(['binance', 'okx', 'bybit', 'gdax', 'gate', 'kucoin', 'mexc', 'bitget', 'huobi', 'bitstamp', 'kraken']);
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
      trustScore: ticker.trust_score || 'unknown',
      lastTradeAt: ticker.timestamp || null,
      tradeUrl: ticker.trade_url || null,
    }))
    .filter(ticker => ticker.priceUsd > 0)
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd);
}


type BookLevel = { price: number; size: number };
type OrderBook = {
  exchange: string; exchangeId: string; pair: string; quoteAsset: string;
  bestBid: number; bestAsk: number; spreadPct: number;
  bidDepthQuote: number; askDepthQuote: number; levels: number; fetchedAt: string;
  bids: BookLevel[]; asks: BookLevel[];
};
type ExecutionEstimate = {
  buyExchange: string; sellExchange: string; buyPair: string; sellPair: string;
  tradeSizeUsd: number; tokenQuantity: number; buyAveragePriceUsd: number; sellAveragePriceUsd: number;
  buyCostUsd: number; sellProceedsUsd: number; grossProfitUsd: number; grossProfitPct: number;
  feeBps: number | null; estimatedFeesUsd: number | null; estimatedNetProfitUsd: number | null;
  feeStatus: 'configured' | 'not_configured'; classification: 'ORDER_BOOK_DEPTH_ESTIMATE_NOT_TRANSFER_ADJUSTED';
};
type RawBook = { bids?: unknown[][]; asks?: unknown[][]; data?: Array<{ bids?: unknown[][]; asks?: unknown[][] }>; result?: { b?: unknown[][]; a?: unknown[][] } };

function summarizeBook(market: CexMarket, bids: unknown[][], asks: unknown[][]): OrderBook | null {
  const bidLevels = bids.map(level => ({ price: numeric(level[0]), size: numeric(level[1]) })).filter(level => level.price > 0 && level.size > 0);
  const askLevels = asks.map(level => ({ price: numeric(level[0]), size: numeric(level[1]) })).filter(level => level.price > 0 && level.size > 0);
  if (!bidLevels.length || !askLevels.length) return null;
  const bestBid = Math.max(...bidLevels.map(level => level.price));
  const bestAsk = Math.min(...askLevels.map(level => level.price));
  if (bestBid <= 0 || bestAsk <= 0 || bestBid > bestAsk) return null;
  return {
    exchange: market.exchange, exchangeId: market.exchangeId, pair: market.pair, quoteAsset: market.targetAsset,
    bestBid, bestAsk, spreadPct: ((bestAsk - bestBid) / ((bestAsk + bestBid) / 2)) * 100,
    bidDepthQuote: bidLevels.reduce((sum, level) => sum + level.price * level.size, 0),
    askDepthQuote: askLevels.reduce((sum, level) => sum + level.price * level.size, 0),
    levels: Math.min(bidLevels.length, askLevels.length), fetchedAt: new Date().toISOString(),
    bids: bidLevels.sort((a, b) => b.price - a.price), asks: askLevels.sort((a, b) => a.price - b.price),
  };
}

async function fetchOrderBook(market: CexMarket): Promise<OrderBook | null> {
  const base = market.baseAsset.toUpperCase();
  const quote = market.targetAsset.toUpperCase();
  if (!/^[A-Z0-9]{2,20}$/.test(base) || !/^[A-Z0-9]{2,20}$/.test(quote)) return null;
  const supportedQuotes = new Set(['USD', 'USDT', 'USDC', 'FDUSD', 'BUSD']);
  if (!supportedQuotes.has(quote)) return null;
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
      next: { revalidate: 10 },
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
  } catch {
    return null;
  }
}

async function getOrderBooks(markets: CexMarket[], tokenSymbol: string): Promise<OrderBook[]> {
  const selected = new Map<string, CexMarket>();
  const supportedQuotes = new Set(['USD', 'USDT', 'USDC', 'FDUSD', 'BUSD']);
  for (const market of markets) {
    if (!selected.has(market.exchangeId) && market.trustScore === 'green'
      && market.baseAsset.toUpperCase() === tokenSymbol
      && supportedQuotes.has(market.targetAsset.toUpperCase())) selected.set(market.exchangeId, market);
  }
  const results = await Promise.all([...selected.values()].map(fetchOrderBook));
  return results.filter((item): item is OrderBook => item !== null);
}



type JupiterQuote = { outAmount?: string; priceImpactPct?: string; errorMessage?: string; errorCode?: string };
type DexCexEstimate = {
  direction: 'JUPITER_BUY_CEX_SELL' | 'CEX_BUY_JUPITER_SELL';
  buyVenue: string; sellVenue: string; cexPair: string;
  tradeSizeUsd: number; tokenQuantity: number; buyCostUsd: number; sellProceedsUsd: number;
  grossProfitUsd: number; grossProfitPct: number; cexFeeBps: number | null;
  estimatedCexFeeUsd: number | null; estimatedNetProfitUsd: number | null;
  jupiterPriceImpactPct: number | null;
  classification: 'JUPITER_QUOTE_AND_CEX_ORDER_BOOK_SNAPSHOT_NOT_TRANSFER_ADJUSTED';
};

const SOLANA_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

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

type DexDexSpread = {
  buyVenue: string; sellVenue: string; buyPriceUsd: number; sellPriceUsd: number;
  grossSpreadUsdPerToken: number; grossSpreadPct: number;
  buyLiquidityUsd: number; sellLiquidityUsd: number;
  buyVolume24hUsd: number; sellVolume24hUsd: number;
  buyPoolUrl: string; sellPoolUrl: string;
  classification: 'INDICATIVE_DEX_POOL_PRICE_SPREAD_NOT_EXECUTABLE';
};

function getDexDexSpreads(markets: DexReference[]): DexDexSpread[] {
  const eligible = markets.filter(market => market.priceUsd > 0 && market.liquidityUsd >= 10000);
  const candidates: DexDexSpread[] = [];
  for (let i = 0; i < eligible.length; i++) {
    for (let j = i + 1; j < eligible.length; j++) {
      const first = eligible[i];
      const second = eligible[j];
      if (first.exchange === second.exchange) continue;
      const buy = first.priceUsd <= second.priceUsd ? first : second;
      const sell = buy === first ? second : first;
      const grossSpreadUsdPerToken = sell.priceUsd - buy.priceUsd;
      const grossSpreadPct = buy.priceUsd > 0 ? grossSpreadUsdPerToken / buy.priceUsd * 100 : 0;
      if (grossSpreadPct <= 0) continue;
      candidates.push({
        buyVenue: 'Solana DEX · ' + buy.exchange, sellVenue: 'Solana DEX · ' + sell.exchange,
        buyPriceUsd: buy.priceUsd, sellPriceUsd: sell.priceUsd,
        grossSpreadUsdPerToken, grossSpreadPct,
        buyLiquidityUsd: buy.liquidityUsd, sellLiquidityUsd: sell.liquidityUsd,
        buyVolume24hUsd: buy.volume24hUsd, sellVolume24hUsd: sell.volume24hUsd,
        buyPoolUrl: buy.poolUrl, sellPoolUrl: sell.poolUrl,
        classification: 'INDICATIVE_DEX_POOL_PRICE_SPREAD_NOT_EXECUTABLE',
      });
    }
  }
  return candidates.sort((a, b) => b.grossSpreadPct - a.grossSpreadPct).slice(0, 10);
}

function readCexFeeBps(): number | null {
  const configured = process.env.SOLCHROME_CEX_TAKER_FEE_BPS?.trim();
  const parsed = configured ? Number(configured) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1000 ? parsed : null;
}

async function getDexCexEstimate(
  mint: string, books: OrderBook[], tradeSizeUsd: number,
): Promise<{ estimate: DexCexEstimate | null; warning: string }> {
  if (!mint || !books.length) return { estimate: null, warning: '' };
  try {
    const decimals = await getTokenDecimals(mint);
    if (decimals === null) return { estimate: null, warning: 'DEX-to-CEX estimate skipped: CoinGecko Onchain did not return verified token decimals.' };
    const usdcAmount = BigInt(Math.round(tradeSizeUsd * 1_000_000)).toString();
    const feeBps = readCexFeeBps();
    const candidates: DexCexEstimate[] = [];

    const jupiterBuy = await getJupiterQuote(SOLANA_USDC_MINT, mint, usdcAmount);
    if (jupiterBuy?.outAmount) {
      const rawOut = BigInt(jupiterBuy.outAmount);
      const tokenQuantity = Number(rawOut) / (10 ** decimals);
      if (Number.isFinite(tokenQuantity) && tokenQuantity > 0) {
        for (const book of books) {
          const sell = sellIntoBids(book, tokenQuantity);
          if (!sell) continue;
          const buyCostUsd = tradeSizeUsd;
          const sellProceedsUsd = sell.proceeds;
          const grossProfitUsd = sellProceedsUsd - buyCostUsd;
          const estimatedCexFeeUsd = feeBps === null ? null : sellProceedsUsd * feeBps / 10000;
          candidates.push({
            direction: 'JUPITER_BUY_CEX_SELL', buyVenue: 'Jupiter · Solana DEX route',
            sellVenue: book.exchange, cexPair: book.pair, tradeSizeUsd, tokenQuantity,
            buyCostUsd, sellProceedsUsd, grossProfitUsd,
            grossProfitPct: grossProfitUsd / buyCostUsd * 100, cexFeeBps: feeBps,
            estimatedCexFeeUsd,
            estimatedNetProfitUsd: estimatedCexFeeUsd === null ? null : grossProfitUsd - estimatedCexFeeUsd,
            jupiterPriceImpactPct: jupiterBuy.priceImpactPct == null ? null : numeric(jupiterBuy.priceImpactPct),
            classification: 'JUPITER_QUOTE_AND_CEX_ORDER_BOOK_SNAPSHOT_NOT_TRANSFER_ADJUSTED',
          });
        }
      }
    }

    for (const book of books) {
      const cexBuy = buyFromAsks(book, tradeSizeUsd);
      if (!cexBuy) continue;
      const rawTokenAmount = BigInt(Math.floor(cexBuy.quantity * (10 ** decimals))).toString();
      if (rawTokenAmount === '0') continue;
      const jupiterSell = await getJupiterQuote(mint, SOLANA_USDC_MINT, rawTokenAmount);
      if (!jupiterSell?.outAmount) continue;
      const sellProceedsUsd = Number(BigInt(jupiterSell.outAmount)) / 1_000_000;
      if (!Number.isFinite(sellProceedsUsd) || sellProceedsUsd <= 0) continue;
      const grossProfitUsd = sellProceedsUsd - cexBuy.spent;
      const estimatedCexFeeUsd = feeBps === null ? null : cexBuy.spent * feeBps / 10000;
      candidates.push({
        direction: 'CEX_BUY_JUPITER_SELL', buyVenue: book.exchange,
        sellVenue: 'Jupiter · Solana DEX route', cexPair: book.pair, tradeSizeUsd,
        tokenQuantity: cexBuy.quantity, buyCostUsd: cexBuy.spent, sellProceedsUsd,
        grossProfitUsd, grossProfitPct: grossProfitUsd / cexBuy.spent * 100,
        cexFeeBps: feeBps, estimatedCexFeeUsd,
        estimatedNetProfitUsd: estimatedCexFeeUsd === null ? null : grossProfitUsd - estimatedCexFeeUsd,
        jupiterPriceImpactPct: jupiterSell.priceImpactPct == null ? null : numeric(jupiterSell.priceImpactPct),
        classification: 'JUPITER_QUOTE_AND_CEX_ORDER_BOOK_SNAPSHOT_NOT_TRANSFER_ADJUSTED',
      });
    }
    candidates.sort((a, b) => (b.estimatedNetProfitUsd ?? b.grossProfitUsd) - (a.estimatedNetProfitUsd ?? a.grossProfitUsd));
    return { estimate: candidates[0] || null, warning: candidates.length ? '' : 'Jupiter did not return a usable route for this token and trade size, or CEX depth was insufficient.' };
  } catch {
    return { estimate: null, warning: 'Jupiter quote or CoinGecko token metadata was unavailable; DEX-to-CEX analysis was skipped.' };
  }
}

function buyFromAsks(book: OrderBook, budgetUsd: number) {
  let remaining = budgetUsd;
  let quantity = 0;
  let spent = 0;
  for (const level of book.asks) {
    const levelCost = level.price * level.size;
    const takeCost = Math.min(remaining, levelCost);
    if (takeCost <= 0) continue;
    quantity += takeCost / level.price;
    spent += takeCost;
    remaining -= takeCost;
    if (remaining <= Math.max(0.000001, budgetUsd * 1e-9)) break;
  }
  if (remaining > Math.max(0.01, budgetUsd * 0.001) || quantity <= 0) return null;
  return { quantity, spent, averagePrice: spent / quantity };
}

function sellIntoBids(book: OrderBook, quantity: number) {
  let remaining = quantity;
  let proceeds = 0;
  for (const level of book.bids) {
    const take = Math.min(remaining, level.size);
    if (take <= 0) continue;
    proceeds += take * level.price;
    remaining -= take;
    if (remaining <= Math.max(1e-10, quantity * 1e-9)) break;
  }
  if (remaining > Math.max(1e-8, quantity * 0.001)) return null;
  return { proceeds, averagePrice: proceeds / quantity };
}

function getExecutionEstimate(books: OrderBook[], tradeSizeUsd: number): ExecutionEstimate | null {
  const configuredFee = process.env.SOLCHROME_CEX_TAKER_FEE_BPS?.trim();
  const parsedFee = configuredFee ? Number(configuredFee) : NaN;
  const feeBps = Number.isFinite(parsedFee) && parsedFee >= 0 && parsedFee <= 1000 ? parsedFee : null;
  const candidates: ExecutionEstimate[] = [];
  for (const buyBook of books) {
    const buy = buyFromAsks(buyBook, tradeSizeUsd);
    if (!buy) continue;
    for (const sellBook of books) {
      if (sellBook.exchangeId === buyBook.exchangeId || sellBook.quoteAsset !== buyBook.quoteAsset) continue;
      const sell = sellIntoBids(sellBook, buy.quantity);
      if (!sell) continue;
      const grossProfitUsd = sell.proceeds - buy.spent;
      const grossProfitPct = buy.spent > 0 ? grossProfitUsd / buy.spent * 100 : 0;
      const estimatedFeesUsd = feeBps === null ? null : (buy.spent + sell.proceeds) * feeBps / 10000;
      candidates.push({
        buyExchange: buyBook.exchange, sellExchange: sellBook.exchange,
        buyPair: buyBook.pair, sellPair: sellBook.pair, tradeSizeUsd,
        tokenQuantity: buy.quantity, buyAveragePriceUsd: buy.averagePrice,
        sellAveragePriceUsd: sell.averagePrice, buyCostUsd: buy.spent,
        sellProceedsUsd: sell.proceeds, grossProfitUsd, grossProfitPct,
        feeBps, estimatedFeesUsd,
        estimatedNetProfitUsd: estimatedFeesUsd === null ? null : grossProfitUsd - estimatedFeesUsd,
        feeStatus: feeBps === null ? 'not_configured' : 'configured',
        classification: 'ORDER_BOOK_DEPTH_ESTIMATE_NOT_TRANSFER_ADJUSTED',
      });
    }
  }
  candidates.sort((a, b) => {
    const aScore = a.estimatedNetProfitUsd ?? a.grossProfitUsd;
    const bScore = b.estimatedNetProfitUsd ?? b.grossProfitUsd;
    return bScore - aScore;
  });
  return candidates[0] || null;
}

export async function GET(request: NextRequest) {
  const coinId = (request.nextUrl.searchParams.get('coinId') || '').trim();
  const mint = (request.nextUrl.searchParams.get('mint') || '').trim();
  const tokenSymbol = (request.nextUrl.searchParams.get('symbol') || '').trim().toUpperCase();
  const requestedSize = Number(request.nextUrl.searchParams.get('tradeSizeUsd') || 1000);
  const tradeSizeUsd = Number.isFinite(requestedSize) ? Math.min(100000, Math.max(10, requestedSize)) : 1000;
  if (!/^[a-z0-9-]{1,100}$/i.test(coinId)) {
    return NextResponse.json({ error: 'A valid CoinGecko coin ID is required.' }, { status: 400 });
  }
  if (tokenSymbol && !/^[A-Z0-9]{1,20}$/.test(tokenSymbol)) {
    return NextResponse.json({ error: 'A valid token symbol is required.' }, { status: 400 });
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
  const orderBooks = tokenSymbol ? await getOrderBooks(markets, tokenSymbol) : [];
  const executionEstimate = orderBooks.length >= 2 ? getExecutionEstimate(orderBooks, tradeSizeUsd) : null;
  const dexCexResult = mint ? await getDexCexEstimate(mint, orderBooks, tradeSizeUsd) : { estimate: null, warning: '' };
  const dexCexEstimate = dexCexResult.estimate;
  const dexDexSpreads = getDexDexSpreads(dexMarkets);
  const warnings = [
    cexResult.status === 'rejected' ? 'Centralized-exchange tickers could not be loaded for this asset.' : '',
    mint && dexResult.status === 'rejected' ? 'Solana DEX pool data could not be loaded from CoinGecko.' : '',
    dexCexResult.warning,
  ].filter(Boolean);

  const eligibleDexMarkets = dexMarkets.filter(market =>
    market.liquidityUsd >= 10000 && market.volume24hUsd >= 1000,
  );
  const eligibleCexMarkets = markets.filter(market =>
    market.volume24hUsd >= 1000 && market.trustScore === 'green',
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
    .filter(item => item.grossSpreadPct > 0)
    .sort((a, b) => b.grossSpreadPct - a.grossSpreadPct)[0] || null;

  return NextResponse.json({
    coinId, mint: mint || null,
    source: 'CoinGecko exchange tickers + direct public exchange order books + CoinGecko Onchain pools',
    fetchedAt: new Date().toISOString(),
    markets, dexMarkets, orderBooks, crossVenue, executionEstimate, dexCexEstimate, dexDexSpreads, warnings,
    message: markets.length ? '' : 'No supported centralized-exchange tickers were returned for this asset.',
    limitation: 'The CoinGecko last-trade spread is indicative only. The order-book estimate simulates a buy across visible asks and a sell across visible bids for the selected USD notional, using the returned depth snapshot. It is not a guaranteed fill and excludes latency, exchange-specific fee tiers unless SOLCHROME_CEX_TAKER_FEE_BPS is configured, deposit/withdrawal availability, transfer costs, network delays, taxes and token restrictions. Stablecoin quote assets are treated as USD-equivalent for this estimate. The optional Jupiter comparison uses CoinGecko Onchain token decimals and Jupiter route output amounts, then compares them with visible CEX book depth. Jupiter route output includes quoted swap-route price impact and route fees, but not wallet execution costs, priority fees, CEX fees unless configured, transfer costs, network delays or deposit/withdrawal restrictions. DEX-to-DEX pool price differences are indicative snapshots only; they do not represent isolated executable quotes from each DEX and exclude swap fees, route price impact, transaction fees and execution risk. Verify the exact asset and network before any transfer.',
  }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
}

// Pure order-book and spread maths. No network access, so it can be tested directly.

export const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export type DexReference = {
  exchange: string; pair: string; priceUsd: number; liquidityUsd: number;
  volume24hUsd: number; poolUrl: string;
};
export type CexMarket = {
  exchange: string; exchangeId: string; pair: string; baseAsset: string; targetAsset: string; priceUsd: number;
  volume24hUsd: number; bidAskSpreadPct: number; trustScore: string;
  lastTradeAt: string | null; tradeUrl: string | null;
  coinId: string; isStale: boolean; isAnomaly: boolean;
};

export type BookLevel = { price: number; size: number };
export type OrderBook = {
  exchange: string; exchangeId: string; pair: string; quoteAsset: string;
  bestBid: number; bestAsk: number; spreadPct: number;
  bidDepthQuote: number; askDepthQuote: number; levels: number; fetchedAt: string;
  bids: BookLevel[]; asks: BookLevel[];
};
export type ExecutionEstimate = {
  buyExchange: string; sellExchange: string; buyPair: string; sellPair: string;
  tradeSizeUsd: number; tokenQuantity: number; buyAveragePriceUsd: number; sellAveragePriceUsd: number;
  buyCostUsd: number; sellProceedsUsd: number; grossProfitUsd: number; grossProfitPct: number;
  feeBps: number | null; estimatedFeesUsd: number | null; estimatedNetProfitUsd: number | null;
  feeStatus: 'configured' | 'not_configured'; classification: 'ORDER_BOOK_DEPTH_ESTIMATE_NOT_TRANSFER_ADJUSTED';
};

export function summarizeBook(market: CexMarket, bids: unknown[][], asks: unknown[][]): OrderBook | null {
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

export type DexCexEstimate = {
  direction: 'JUPITER_BUY_CEX_SELL' | 'CEX_BUY_JUPITER_SELL';
  buyVenue: string; sellVenue: string; cexPair: string;
  tradeSizeUsd: number; tokenQuantity: number; buyCostUsd: number; sellProceedsUsd: number;
  grossProfitUsd: number; grossProfitPct: number; cexFeeBps: number | null;
  estimatedCexFeeUsd: number | null; estimatedNetProfitUsd: number | null;
  jupiterPriceImpactPct: number | null;
  classification: 'JUPITER_QUOTE_AND_CEX_ORDER_BOOK_SNAPSHOT_NOT_TRANSFER_ADJUSTED';
};

export type DexDexSpread = {
  buyVenue: string; sellVenue: string; buyPriceUsd: number; sellPriceUsd: number;
  grossSpreadUsdPerToken: number; grossSpreadPct: number;
  buyLiquidityUsd: number; sellLiquidityUsd: number;
  buyVolume24hUsd: number; sellVolume24hUsd: number;
  buyPoolUrl: string; sellPoolUrl: string;
  classification: 'INDICATIVE_DEX_POOL_PRICE_SPREAD_NOT_EXECUTABLE';
};

// A wider gap between pools almost always means a broken price, not an opportunity.
export const MAX_PLAUSIBLE_SPREAD_PCT = 5;

export function getDexDexSpreads(markets: DexReference[]): DexDexSpread[] {
  const eligible = markets.filter(market => market.priceUsd > 0 && market.liquidityUsd >= 10000 && market.volume24hUsd >= 1000);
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
      if (grossSpreadPct <= 0 || grossSpreadPct > MAX_PLAUSIBLE_SPREAD_PCT) continue;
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

export const DEFAULT_FEE_BPS = 10;

// The visitor's own fee wins, then the server setting, then a typical 0.10% per side.
export function resolveFeeBps(requested: string | null | undefined, configured = process.env.SOLCHROME_CEX_TAKER_FEE_BPS): number {
  return readCexFeeBps(requested ?? '') ?? readCexFeeBps(configured ?? '') ?? DEFAULT_FEE_BPS;
}

export function readCexFeeBps(value = process.env.SOLCHROME_CEX_TAKER_FEE_BPS): number | null {
  const configured = value?.trim();
  const parsed = configured ? Number(configured) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1000 ? parsed : null;
}

export function buyFromAsks(book: OrderBook, budgetUsd: number) {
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

export function sellIntoBids(book: OrderBook, quantity: number) {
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

export function getExecutionEstimate(
  books: OrderBook[], tradeSizeUsd: number, feeBps: number | null = readCexFeeBps(),
): ExecutionEstimate | null {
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

export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const SOLANA_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
// Quotes counted as one dollar. FDUSD and BUSD are left out: trading below $1, they made phantom profits.
export const SUPPORTED_QUOTES = new Set(['USD', 'USDT', 'USDC']);
const MIN_TICKER_VOLUME_USD = 1000;
const MAX_REFERENCE_DEVIATION = 0.1;

// Exchanges list SOL, not the wrapped token, so wrapped SOL is looked up as SOL.
export function tickerCoinId(coinId: string, mint: string) {
  return mint === SOL_MINT || coinId === 'wrapped-solana' ? 'solana' : coinId;
}

export function isUsableTicker(market: CexMarket, coinId: string) {
  return market.coinId === coinId && !market.isStale && !market.isAnomaly && market.volume24hUsd >= MIN_TICKER_VOLUME_USD;
}

// Markets arrive sorted by volume, so the first one per exchange and quote is the most active.
export function selectBookMarkets(markets: CexMarket[], coinId: string) {
  const selected = new Map<string, CexMarket>();
  for (const market of markets) {
    const quote = market.targetAsset.toUpperCase();
    const key = market.exchangeId + ':' + quote;
    if (!selected.has(key) && SUPPORTED_QUOTES.has(quote) && isUsableTicker(market, coinId)) selected.set(key, market);
  }
  return [...selected.values()];
}

export function medianPrice(markets: CexMarket[]): number | null {
  const prices = markets.map(market => market.priceUsd).filter(price => price > 0).sort((a, b) => a - b);
  if (!prices.length) return null;
  const middle = Math.floor(prices.length / 2);
  return prices.length % 2 ? prices[middle] : (prices[middle - 1] + prices[middle]) / 2;
}

// Guards against a symbol that means a different token on one exchange.
export function isNearReference(book: OrderBook, reference: number) {
  return Math.abs((book.bestBid + book.bestAsk) / 2 - reference) / reference <= MAX_REFERENCE_DEVIATION;
}

export type JupiterQuote = { outAmount?: string; priceImpactPct?: string; errorMessage?: string; errorCode?: string };

export async function getDexCexEstimate({ mint, books, tradeSizeUsd, decimals, feeBps, quote }: {
  mint: string; books: OrderBook[]; tradeSizeUsd: number; decimals: number; feeBps: number | null;
  quote: (inputMint: string, outputMint: string, amount: string) => Promise<JupiterQuote | null>;
}): Promise<{ estimate: DexCexEstimate | null; warning: string }> {
  const candidates: DexCexEstimate[] = [];
  // Jupiter returns price impact as a fraction.
  const impactPct = (result: JupiterQuote) => result.priceImpactPct == null ? null : numeric(result.priceImpactPct) * 100;

  const jupiterBuy = await quote(SOLANA_USDC_MINT, mint, BigInt(Math.round(tradeSizeUsd * 1_000_000)).toString());
  const tokenQuantity = jupiterBuy?.outAmount ? Number(jupiterBuy.outAmount) / 10 ** decimals : 0;
  if (jupiterBuy && tokenQuantity > 0) {
    for (const book of books) {
      const sell = sellIntoBids(book, tokenQuantity);
      if (!sell) continue;
      const grossProfitUsd = sell.proceeds - tradeSizeUsd;
      const fee = feeBps === null ? null : sell.proceeds * feeBps / 10000;
      candidates.push({
        direction: 'JUPITER_BUY_CEX_SELL', buyVenue: 'Jupiter · Solana DEX route', sellVenue: book.exchange,
        cexPair: book.pair, tradeSizeUsd, tokenQuantity, buyCostUsd: tradeSizeUsd, sellProceedsUsd: sell.proceeds,
        grossProfitUsd, grossProfitPct: grossProfitUsd / tradeSizeUsd * 100, cexFeeBps: feeBps,
        estimatedCexFeeUsd: fee, estimatedNetProfitUsd: fee === null ? null : grossProfitUsd - fee,
        jupiterPriceImpactPct: impactPct(jupiterBuy),
        classification: 'JUPITER_QUOTE_AND_CEX_ORDER_BOOK_SNAPSHOT_NOT_TRANSFER_ADJUSTED',
      });
    }
  }

  // Every CEX buy spends the same budget, so the one receiving the most tokens is the best.
  // Quoting only that one keeps the request within Jupiter's rate limits.
  const cexBuy = books
    .map(book => ({ book, fill: buyFromAsks(book, tradeSizeUsd) }))
    .flatMap(({ book, fill }) => fill ? [{ book, fill }] : [])
    .sort((a, b) => b.fill.quantity - a.fill.quantity)[0];
  if (cexBuy) {
    const { book, fill } = cexBuy;
    const amount = BigInt(Math.floor(fill.quantity * 10 ** decimals)).toString();
    const jupiterSell = amount === '0' ? null : await quote(mint, SOLANA_USDC_MINT, amount);
    const proceeds = jupiterSell?.outAmount ? Number(jupiterSell.outAmount) / 1_000_000 : 0;
    if (jupiterSell && proceeds > 0) {
      const grossProfitUsd = proceeds - fill.spent;
      const fee = feeBps === null ? null : fill.spent * feeBps / 10000;
      candidates.push({
        direction: 'CEX_BUY_JUPITER_SELL', buyVenue: book.exchange, sellVenue: 'Jupiter · Solana DEX route',
        cexPair: book.pair, tradeSizeUsd, tokenQuantity: fill.quantity, buyCostUsd: fill.spent,
        sellProceedsUsd: proceeds, grossProfitUsd, grossProfitPct: grossProfitUsd / fill.spent * 100,
        cexFeeBps: feeBps, estimatedCexFeeUsd: fee,
        estimatedNetProfitUsd: fee === null ? null : grossProfitUsd - fee,
        jupiterPriceImpactPct: impactPct(jupiterSell),
        classification: 'JUPITER_QUOTE_AND_CEX_ORDER_BOOK_SNAPSHOT_NOT_TRANSFER_ADJUSTED',
      });
    }
  }

  candidates.sort((a, b) => (b.estimatedNetProfitUsd ?? b.grossProfitUsd) - (a.estimatedNetProfitUsd ?? a.grossProfitUsd));
  return {
    estimate: candidates[0] || null,
    warning: candidates.length ? '' : 'Jupiter did not return a usable route for this token and trade size, or exchange depth was insufficient.',
  };
}

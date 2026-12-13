import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buyFromAsks, getDexCexEstimate, getDexDexSpreads, getExecutionEstimate, isNearReference, isUsableTicker, medianPrice, selectBookMarkets, tickerCoinId, readCexFeeBps, resolveFeeBps, sellIntoBids, summarizeBook,
  type CexMarket, type OrderBook,
} from './arbitrage';

const market = (exchangeId: string, targetAsset = 'USDT'): CexMarket => ({
  exchange: exchangeId, exchangeId, pair: 'SOL/' + targetAsset, baseAsset: 'SOL', targetAsset,
  priceUsd: 100, volume24hUsd: 1e6, bidAskSpreadPct: 0.01, trustScore: '', coinId: 'solana', isStale: false, isAnomaly: false, lastTradeAt: null, tradeUrl: null,
});
const book = (id: string, bids: number[][], asks: number[][], quote = 'USDT'): OrderBook =>
  summarizeBook(market(id, quote), bids, asks) as OrderBook;
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test('summarizeBook sorts levels and rejects empty or crossed books', () => {
  const b = book('a', [[98, 1], [99, 1]], [[102, 1], [101, 1]]);
  assert.deepEqual([b.bestBid, b.bestAsk], [99, 101]);
  assert.equal(summarizeBook(market('a'), [], [[101, 1]]), null);
  assert.equal(summarizeBook(market('a'), [[102, 1]], [[101, 1]]), null);
});

test('buying walks up the asks and refuses a book that is too thin', () => {
  const b = book('a', [[99, 5]], [[100, 1], [110, 10]]);
  const fill = buyFromAsks(b, 210)!;
  near(fill.quantity, 2);
  near(fill.spent, 210);
  near(fill.averagePrice, 105);
  assert.equal(buyFromAsks(b, 10_000), null);
});

test('selling walks down the bids and refuses a book that is too thin', () => {
  const b = book('a', [[100, 1], [90, 1]], [[101, 1]]);
  near(sellIntoBids(b, 2)!.proceeds, 190);
  assert.equal(sellIntoBids(b, 3), null);
});

test('execution estimate charges the fee on both legs', () => {
  const books = [book('cheap', [[99, 50]], [[100, 50]]), book('dear', [[103, 50]], [[104, 50]])];
  const gross = getExecutionEstimate(books, 1000, null)!;
  assert.equal(gross.buyExchange, 'cheap');
  assert.equal(gross.sellExchange, 'dear');
  near(gross.grossProfitUsd, 30);
  assert.equal(gross.estimatedNetProfitUsd, null);
  near(getExecutionEstimate(books, 1000, 10)!.estimatedNetProfitUsd!, 30 - 2.03);
});

test('execution estimate never mixes quote currencies', () => {
  const books = [book('a', [[99, 50]], [[100, 50]], 'USDT'), book('b', [[103, 50]], [[104, 50]], 'USD')];
  assert.equal(getExecutionEstimate(books, 1000, null), null);
});

test('the fee assumption must be a number from 0 to 1000 bps', () => {
  assert.equal(readCexFeeBps('10'), 10);
  assert.equal(readCexFeeBps('0'), 0);
  for (const bad of [undefined, '', '  ', 'x', '-1', '1001']) assert.equal(readCexFeeBps(bad), null);
});

test('DEX spreads ignore thin pools and are ranked by percentage', () => {
  const pool = (exchange: string, priceUsd: number, liquidityUsd = 50_000) =>
    ({ exchange, pair: 'A/B', priceUsd, liquidityUsd, volume24hUsd: 5000, poolUrl: '' });
  const spreads = getDexDexSpreads([pool('a', 100), pool('b', 101), pool('c', 102), pool('thin', 500, 10)]);
  near(spreads[0].grossSpreadPct, 2);
  assert.equal(spreads.length, 3);
});

test('a ticker with no trust score is usable; stale, anomalous, quiet or other-token ones are not', () => {
  const ok = market('binance');
  assert.equal(isUsableTicker(ok, 'solana'), true);
  for (const change of [{ isStale: true }, { isAnomaly: true }, { volume24hUsd: 10 }, { coinId: 'other' }]) {
    assert.equal(isUsableTicker({ ...ok, ...change }, 'solana'), false, JSON.stringify(change));
  }
});

test('wrapped SOL is looked up as SOL', () => {
  const mint = 'So11111111111111111111111111111111111111112';
  assert.equal(tickerCoinId('wrapped-solana', ''), 'solana');
  assert.equal(tickerCoinId('anything', mint), 'solana');
  assert.equal(tickerCoinId('bonk', 'OtherMint'), 'bonk');
});

test('one order book per exchange and quote currency', () => {
  const picked = selectBookMarkets([
    market('binance', 'USDT'), market('binance', 'USDT'), market('binance', 'USDC'), market('kraken', 'USD'), market('kraken', 'EUR'),
  ], 'solana');
  assert.deepEqual(picked.map(m => m.exchangeId + ':' + m.targetAsset), ['binance:USDT', 'binance:USDC', 'kraken:USD']);
});

test('books far from the reference price are rejected', () => {
  assert.equal(medianPrice([market('a'), { ...market('b'), priceUsd: 102 }, { ...market('c'), priceUsd: 900 }]), 102);
  assert.equal(medianPrice([]), null);
  assert.equal(isNearReference(book('a', [[99, 1]], [[101, 1]]), 100), true);
  assert.equal(isNearReference(book('a', [[199, 1]], [[201, 1]]), 100), false);
});

test('Jupiter comparison sells the cheapest CEX fill, using two quotes, with price impact in percent', async () => {
  const calls: string[] = [];
  const books = [book('dear', [[100, 100]], [[110, 100]]), book('cheap', [[90, 100]], [[95, 100]])];
  const { estimate } = await getDexCexEstimate({
    mint: 'MINT', books, tradeSizeUsd: 950, decimals: 6, feeBps: null,
    quote: async (input, _output, amount) => {
      calls.push(input + ':' + amount);
      // 950 USDC buys 9 tokens on Jupiter; 10 tokens sell for 1,000 USDC.
      return input === 'MINT' ? { outAmount: '1000000000', priceImpactPct: '-0.01' } : { outAmount: '9000000', priceImpactPct: '-0.02' };
    },
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[1], 'MINT:10000000');
  assert.equal(estimate!.buyVenue, 'cheap');
  near(estimate!.grossProfitUsd, 50);
  near(estimate!.jupiterPriceImpactPct!, -1);
});

test('a failed Jupiter quote is explained', async () => {
  const result = await getDexCexEstimate({
    mint: 'MINT', books: [book('a', [[99, 100]], [[100, 100]])], tradeSizeUsd: 100, decimals: 6, feeBps: null,
    quote: async () => null,
  });
  assert.equal(result.estimate, null);
  assert.match(result.warning, /Jupiter/);
});

test('stablecoins that drift from a dollar are not compared', () => {
  assert.deepEqual(selectBookMarkets([market('binance', 'FDUSD'), market('binance', 'BUSD')], 'solana'), []);
});

test('the visitor fee wins over the server setting, with a default when neither is valid', () => {
  assert.equal(resolveFeeBps('0', '25'), 0);
  assert.equal(resolveFeeBps(null, '25'), 25);
  assert.equal(resolveFeeBps('abc', ''), 10);
});

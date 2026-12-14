import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDexDexSpreads, getDexEstimate, RateLimitError, resolveNetworkCost, selectVenues, SOLANA_USDC_MINT, VENUES, venuePoolPrice, type Quote,
} from './arbitrage';

const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);
const venues = VENUES.slice(0, 3);
const pool = (exchange: string, priceUsd: number, liquidityUsd = 50_000) =>
  ({ exchange, pair: 'A/B', priceUsd, liquidityUsd, volume24hUsd: 5000, poolUrl: '' });
// How many tokens each DEX gives for the budget, and how many dollars it pays per token.
const market = (tokens: Record<string, number>, price: Record<string, number>, calls: string[] = []): Quote =>
  async (input, _output, amount, venue) => {
    calls.push((input === SOLANA_USDC_MINT ? 'buy ' : 'sell ') + venue.id);
    const out = input === SOLANA_USDC_MINT ? tokens[venue.id] : price[venue.id] * Number(amount);
    return out ? { outAmount: String(Math.round(out)), priceImpactPct: '-0.01' } : null;
  };
const run = (quote: Quote) => getDexEstimate({ mint: 'MINT', venues, tradeSizeUsd: 1000, networkCostUsd: 0.05, quote });

test('the estimate buys on one DEX, sells on another and subtracts the network cost', async () => {
  const calls: string[] = [];
  // 1,000 USDC buys 10 tokens on Raydium; Orca pays $101 a token.
  const { estimate } = await run(market({ raydium: 10e6, orca: 9.8e6, meteora: 9.9e6 }, { raydium: 100, orca: 101, meteora: 99 }, calls));
  assert.deepEqual([estimate!.buyVenue, estimate!.sellVenue], ['Raydium', 'Orca']);
  near(estimate!.grossProfitUsd, 10);
  near(estimate!.estimatedNetProfitUsd, 9.95);
  near(estimate!.priceImpactPct!, 2);
  assert.equal(calls.length, 6);
});

test('the DEX that is cheapest to buy on can still be the best place to sell', async () => {
  // Raydium sells most tokens and pays the most, so the second-best buy is sold there.
  const { estimate } = await run(market({ raydium: 10e6, orca: 9.99e6 }, { raydium: 101, orca: 90 }));
  assert.deepEqual([estimate!.buyVenue, estimate!.sellVenue], ['Orca', 'Raydium']);
  near(estimate!.grossProfitUsd, 8.99);
});

test('a DEX is never compared with itself', async () => {
  const result = await run(market({ raydium: 10e6 }, { raydium: 100 }));
  assert.equal(result.estimate, null);
  assert.match(result.warning, /second DEX/);
});

test('an implausible gap is treated as bad data', async () => {
  const result = await run(market({ raydium: 10e6 }, { orca: 200 }));
  assert.equal(result.estimate, null);
  assert.match(result.warning, /above 5%/);
});

test('a rate-limited quote gives no estimate rather than a partial one', async () => {
  const quote = market({ raydium: 10e6, orca: 9.8e6 }, { orca: 101, meteora: 99 });
  const result = await run(async (...args) => {
    if (args[3].id === 'meteora') throw new RateLimitError();
    return quote(...args);
  });
  assert.equal(result.estimate, null);
  assert.equal(result.rateLimited, true);
  assert.match(result.warning, /rate limit/);
});

test('failed quotes are explained', async () => {
  const result = await run(async () => { throw new Error('down'); });
  assert.equal(result.estimate, null);
  assert.match(result.warning, /unavailable/);
});

test('the venues with the most liquidity are quoted', () => {
  const picked = selectVenues([pool('pumpswap', 1, 900), pool('raydium-clmm', 1, 500), pool('unknown', 1, 9999)]);
  assert.deepEqual(picked.map(venue => venue.id), ['pumpswap', 'raydium', 'orca']);
});

test('DEX spreads ignore thin pools and are ranked by percentage', () => {
  const spreads = getDexDexSpreads([pool('a', 100), pool('b', 101), pool('c', 102), pool('thin', 500, 10)]);
  near(spreads[0].grossSpreadPct, 2);
  assert.equal(spreads.length, 3);
});

test('the visitor network cost wins over the server setting, with a default when neither is valid', () => {
  assert.equal(resolveNetworkCost('0', '2'), 0);
  assert.equal(resolveNetworkCost(null, '2'), 2);
  assert.equal(resolveNetworkCost('abc', ''), 0.05);
  assert.equal(resolveNetworkCost('101', ''), 0.05);
});

test('DEXs in Jupiter’s route are quoted even without a listed pool', () => {
  const picked = selectVenues([pool('orca', 1, 500)], ['BisonFi'], 2);
  assert.deepEqual(picked.map(venue => venue.name), ['BisonFi', 'Orca']);
});

test('a venue shows the CoinGecko price of its deepest pool', () => {
  const pools = [pool('raydium', 1, 100), pool('raydium-clmm', 2, 900), pool('orca', 3)];
  assert.equal(venuePoolPrice(pools, 'Raydium')!.priceUsd, 2);
  assert.equal(venuePoolPrice(pools, 'Meteora'), null);
});

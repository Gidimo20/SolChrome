import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTrade, groupWhaleTrades, walletTags, type PoolTrade, type Token } from './whales';

const token = (symbol: string, priceUsd = 2): Token => ({ address: symbol === 'USDC' ? 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' : symbol + 'mint', name: symbol, symbol, priceUsd });
const trade = (extra: Partial<PoolTrade> = {}): PoolTrade => ({
  wallet: 'w1', signature: 's1', kind: 'buy', usd: 200_000, timestamp: '2026-01-01T00:00:00Z',
  venue: 'Orca', base: token('BONK'), quote: token('USDC', 1), ...extra,
});

test('stablecoin swaps are ignored, including unlisted dollar tokens', () => {
  assert.equal(classifyTrade(trade({ base: token('SLUSD', 1.001) })), null);
  assert.equal(classifyTrade(trade({ base: token('USDT', 1) })), null);
});

test('receiving dollars for a token is a sell of that token', () => {
  const result = classifyTrade(trade({ kind: 'sell' }))!;
  assert.deepEqual([result.direction, result.token.symbol], ['SELL', 'BONK']);
  assert.equal(classifyTrade(trade())!.direction, 'BUY');
});

test('repeat trades by one wallet are grouped, small and duplicate ones dropped', () => {
  const [group, ...rest] = groupWhaleTrades([
    trade(), trade({ signature: 's2', timestamp: '2026-01-02T00:00:00Z' }), trade(), trade({ signature: 's3', usd: 50 }),
  ], 100_000);
  assert.equal(rest.length, 0);
  assert.deepEqual([group.tradeCount, group.totalUsd, group.signature], [2, 400_000, 's2']);
});

test('pools without a major token are ignored', () => {
  assert.deepEqual(groupWhaleTrades([trade({ quote: token('JUNK') })], 100_000), []);
});

test('a wallet buying and selling similar amounts is marked two-way', () => {
  const groups = groupWhaleTrades([trade(), trade({ signature: 's2', kind: 'sell' })], 100_000);
  assert.deepEqual(groups.map(group => group.twoWay), [true, true]);
});

test('a token swapped for SOL is a sell of the token, not a buy of SOL', () => {
  const sol: Token = { address: 'So11111111111111111111111111111111111111112', name: 'SOL', symbol: 'SOL', priceUsd: 57 };
  const pair = { base: token('WIF'), quote: sol };
  const groups = groupWhaleTrades([trade(pair), trade({ ...pair, kind: 'sell', signature: 's2' })], 100_000);
  assert.deepEqual(groups.map(group => group.direction + ' ' + group.tokenSymbol).sort(), ['BUY WIF', 'SELL WIF']);
  assert.ok(groups.every(group => group.twoWay));
  // SOL itself is still reported when it is traded against dollars.
  assert.equal(classifyTrade(trade({ base: sol }))!.token.symbol, 'SOL');
  assert.equal(classifyTrade(trade({ base: sol, kind: 'sell' }))!.direction, 'SELL');
});

test('wallet tags describe activity and size, and skip an unknown balance', () => {
  const groups = groupWhaleTrades([
    trade({ usd: 400_000 }), trade({ signature: 's2', usd: 400_000 }), trade({ signature: 's3', usd: 400_000 }),
    trade({ signature: 's4', base: token('WIF') }),
  ], 100_000);
  assert.deepEqual(walletTags(groups[0], groups, 12_345), ['$1M+', 'Repeat buyer', '2 tokens', 'Holds 12.3K SOL']);
  assert.deepEqual(walletTags(groups[1], groups), ['2 tokens']);
});

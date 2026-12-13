import test from 'node:test';
import assert from 'node:assert/strict';
import { thin, topTokens, treemap } from './tokens';
import { NATIVE_SOL } from './wallet';

test('top tokens leave out dollar tokens, staked SOL and coins with no Solana address', () => {
  const row = (id: string, symbol: string, price: number) => ({ id, symbol, name: id, current_price: price, total_volume: 5, price_change_percentage_24h: 0 });
  const mints: Record<string, string> = { jup: 'jupMint', 'usd-coin': 'usdcMint', jito: 'jitoMint', pegged: 'peggedMint' };
  const tokens = topTokens([row('usd-coin', 'usdc', 1), row('solana', 'sol', 57), row('jito', 'jitosol', 70), row('pegged', 'abc', 1.001), row('jup', 'jup', 0.2), row('bnb', 'bnb', 600)], id => mints[id]);
  assert.deepEqual(tokens.map(token => [token.symbol, token.mint]), [['SOL', NATIVE_SOL], ['JUP', 'jupMint']]);
});

test('a missing change stays missing instead of becoming zero', () => {
  const [token] = topTokens([{ id: 'jup', symbol: 'jup', current_price: 2, price_change_percentage_24h: null }], () => 'mint');
  assert.equal(token.change24hPct, null);
});

test('a thinned line keeps its ends', () => {
  const line = thin(Array.from({ length: 168 }, (_, index) => index), 28);
  assert.deepEqual([line.length, line[0], line[27]], [28, 0, 167]);
});

test('heatmap blocks fill the area, match their weights and never overlap', () => {
  const weights = [60, 25, 9, 4, 1, 1];
  const tiles = treemap(weights, value => value, 100, 50);
  assert.equal(tiles.length, weights.length);
  for (const tile of tiles) {
    assert.ok(Math.abs(tile.width * tile.height - tile.item * 50) < 1e-6);
    assert.ok(tile.x >= -1e-6 && tile.y >= -1e-6 && tile.x + tile.width <= 100 + 1e-6 && tile.y + tile.height <= 50 + 1e-6);
  }
  for (const a of tiles) for (const b of tiles) if (a !== b) {
    assert.ok(a.x + a.width <= b.x + 1e-6 || b.x + b.width <= a.x + 1e-6 || a.y + a.height <= b.y + 1e-6 || b.y + b.height <= a.y + 1e-6);
  }
});

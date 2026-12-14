import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as assetMarkets } from '../app/api/asset-markets/route';
import { GET as overview } from '../app/api/overview/route';
import { GET as trending } from '../app/api/trending/route';

test('an arbitrage estimate is never stored by a cache', async context => {
  context.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const response = await assetMarkets(new NextRequest('https://site.test/api/asset-markets?mint=So11111111111111111111111111111111111111112'));
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('a trending pool lists the traded token, not the SOL it is paired with', async context => {
  const sol = 'So11111111111111111111111111111111111111112';
  const token = (address: string, symbol: string) => ({ id: 'solana_' + address, attributes: { address, symbol, name: symbol } });
  const pool = (base: string, quote: string) => ({
    attributes: { address: base + quote, reserve_in_usd: '500000', volume_usd: { h24: '9' }, base_token_price_usd: '1', quote_token_price_usd: '2', price_change_percentage: { h24: '5' } },
    relationships: { base_token: { data: { id: 'solana_' + base } }, quote_token: { data: { id: 'solana_' + quote } } },
  });
  context.mock.method(globalThis, 'fetch', async () => Response.json({
    data: [pool('wif', sol), pool(sol, 'bonk'), pool('usdc', 'jup')],
    included: [token(sol, 'SOL'), token('wif', 'WIF'), token('bonk', 'BONK'), token('usdc', 'USDC'), token('jup', 'JUP')],
  }));
  const { coins } = await (await trending(new Request('https://site.test/api/trending'))).json();
  assert.deepEqual(coins.map((coin: any) => [coin.symbol, coin.priceUsd, coin.change24hPct]), [['WIF', 1, 5], ['BONK', 2, null], ['JUP', 2, null]]);
});

test('top tokens leave out coins that are only bridged to Solana', async context => {
  const row = (id: string) => ({ id, symbol: id, name: id, current_price: 5, total_volume: 1 });
  context.mock.method(globalThis, 'fetch', async (url: string) => Response.json(String(url).includes('/coins/list')
    ? [{ id: 'aave', platforms: { ethereum: 'a', solana: 'b' } }, { id: 'bonk', platforms: { solana: 'bonkMint', ethereum: 'c' } }]
    : [row('aave'), row('bonk')]));
  const { tokens } = await (await overview()).json();
  assert.deepEqual(tokens.map((token: any) => token.mint), ['bonkMint']);
});

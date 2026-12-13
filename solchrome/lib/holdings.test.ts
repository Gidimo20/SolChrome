import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET } from '../app/api/holdings/route';
import { NATIVE_SOL } from './wallet';

const wallet = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const account = (mint: string, uiAmountString: string, decimals = 6) => ({ account: { data: { parsed: { info: { mint, tokenAmount: { uiAmountString, decimals } } } } } });
const call = () => GET(new NextRequest('https://site.test/api/holdings?address=' + wallet));

function answers(failProgram = '') {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/simple/price')) return Response.json({ solana: { usd: 50 } });
    if (url.includes('/tokens/multi/')) return Response.json({ data: [
      { attributes: { address: 'good', name: 'Good', symbol: 'GOOD', price_usd: '2', total_reserve_in_usd: '900000', coingecko_coin_id: 'good' } },
      { attributes: { address: 'whale', name: 'Whale', symbol: 'WHALE', price_usd: '20', total_reserve_in_usd: '50000' } },
      { attributes: { address: 'scam', name: 'Scam', symbol: 'SCAM', price_usd: '1000000', total_reserve_in_usd: '40' } },
    ] });
    const { method, params } = JSON.parse(String(init?.body));
    if (method === 'getBalance') return Response.json({ result: { value: 2_000_000_000 } });
    if (failProgram && params[1].programId.startsWith(failProgram)) return new Response('', { status: 500 });
    return Response.json({ result: { value: params[1].programId.startsWith('Tokenkeg') ? [account('good', '10'), account('good', '5'), account('nft', '1', 0), account('empty', '0')] : [account('scam', '3'), account('mystery', '7'), account('whale', '9000')] } });
  };
}

test('holdings add up accounts, and a price from a tiny pool is left out of the total', async context => {
  context.mock.method(globalThis, 'fetch', answers());
  const data = await (await call()).json();
  assert.equal(data.totalUsd, 130);
  assert.equal(data.leftOut, 3);
  assert.deepEqual(data.holdings.map((item: any) => [item.mint, item.amount, item.valueUsd, item.thin]), [
    [NATIVE_SOL, 2, 100, false], ['good', 15, 30, false], ['mystery', 7, null, false], ['scam', 3, 3_000_000, true], ['whale', 9000, 180_000, true],
  ]);
});

test('a wallet that could only be partly read is an error, not a smaller wallet', async context => {
  context.mock.method(globalThis, 'fetch', answers('Tokenz'));
  context.mock.method(console, 'error', () => {});
  assert.equal((await call()).status, 502);
});

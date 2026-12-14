import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DexDexSpread, DexEstimate } from './arbitrage';
import { summarize, toCheckRow } from './reality-check';

const spread = { grossSpreadPct: 0.6 } as DexDexSpread;
const estimate = { tradeSizeUsd: 1000, grossProfitUsd: 2, networkCostUsd: 0, buyVenue: 'Orca', sellVenue: 'Meteora' } as DexEstimate;
const input = { mint: 'm', spread, estimate, rateLimited: false };

test('a check keeps the site network cost, whatever the visitor typed', () => {
  delete process.env.SOLCHROME_NETWORK_COST_USD;
  assert.equal(toCheckRow(input, 0)?.net_usd, 1.95);
});

test('incomplete or incomparable checks are not counted', () => {
  assert.equal(toCheckRow({ ...input, rateLimited: true }), null);
  assert.equal(toCheckRow({ ...input, estimate: null }), null);
  assert.equal(toCheckRow({ ...input, spread: undefined }), null);
  assert.equal(toCheckRow({ ...input, estimate: { ...estimate, tradeSizeUsd: 100 } }), null);
});

test('the summary counts winners and takes medians', () => {
  const board = summarize([{ mint: 'a', gap_pct: 0.2, net_usd: -3 }, { mint: 'a', gap_pct: 0.4, net_usd: 1 }, { mint: 'b', gap_pct: 0.6, net_usd: -1 }]);
  assert.deepEqual(board, { checks: 3, tokens: 2, profitable: 1, medianGapUsd: 4, medianNetUsd: -1 });
});

test('with no checks there are no medians to show as zero', () => {
  assert.equal(summarize([]).medianNetUsd, null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { bestEstimate } from './estimates';

test('the best estimate is the one with the higher result', () => {
  const leg = { tradeSizeUsd: 1000, grossProfitPct: 0, estimatedNetProfitUsd: null };
  const best = bestEstimate({
    executionEstimate: { ...leg, grossProfitUsd: 1, buyExchange: 'a', sellExchange: 'b', buyPair: '', sellPair: '', feeBps: null },
    dexCexEstimate: { ...leg, grossProfitUsd: 2, buyVenue: 'c', sellVenue: 'd', cexPair: '', cexFeeBps: null, jupiterPriceImpactPct: null },
  });
  assert.equal(best!.buy, 'c');
  assert.equal(bestEstimate({}), null);
});

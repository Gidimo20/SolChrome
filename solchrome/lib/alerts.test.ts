import test from 'node:test';
import assert from 'node:assert/strict';
import { decideAlert, parseAlertConfig } from './alerts';

const asset = { mint: 'So11111111111111111111111111111111111111112', symbol: 'SOL' };

test('an alert fires once per crossing and survives missing data', () => {
  assert.deepEqual(decideAlert(false, 5, 1), { send: true, above: true });
  assert.deepEqual(decideAlert(true, 5, 1), { send: false, above: true });
  assert.deepEqual(decideAlert(true, null, 1), { send: false, above: true });
  assert.deepEqual(decideAlert(true, 0, 1), { send: false, above: false });
});

test('only a small, well-formed watchlist is accepted', () => {
  const good = { assets: [asset], size: 1000, minimum: 1, cost: 0.05 };
  assert.ok(parseAlertConfig(good));
  for (const bad of [null, { ...good, assets: [] }, { ...good, assets: Array(6).fill(asset) }, { ...good, size: 1 },
    { ...good, cost: '1' }, { ...good, cost: 101 }, { ...good, assets: [{ ...asset, mint: 'no' }] }]) {
    assert.equal(parseAlertConfig(bad), null, JSON.stringify(bad));
  }
});

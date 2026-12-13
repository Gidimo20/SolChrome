import test from 'node:test';
import assert from 'node:assert/strict';
import { NATIVE_SOL, summarizeTransaction } from './wallet';

test('nets what a wallet received and sent, ignoring rent-sized SOL moves', () => {
  const activity = summarizeTransaction({
    signature: 's', type: 'SWAP', source: 'JUPITER', timestamp: 0,
    nativeTransfers: [{ fromUserAccount: 'me', toUserAccount: 'x', amount: 2_000_000 }],
    tokenTransfers: [
      { fromUserAccount: 'me', toUserAccount: 'x', mint: 'USDC', tokenAmount: 100 },
      { fromUserAccount: 'x', toUserAccount: 'me', mint: 'JUP', tokenAmount: 500 },
      { fromUserAccount: 'a', toUserAccount: 'b', mint: 'OTHER', tokenAmount: 9 },
    ],
  }, 'me');
  assert.deepEqual(activity.changes, [{ mint: 'USDC', amount: -100 }, { mint: 'JUP', amount: 500 }]);
  assert.equal(activity.type, 'swap');
});

test('a larger SOL transfer is kept and a failed transaction is marked', () => {
  const activity = summarizeTransaction({ transactionError: {}, nativeTransfers: [{ fromUserAccount: 'x', toUserAccount: 'me', amount: 1_500_000_000 }] }, 'me');
  assert.deepEqual(activity.changes, [{ mint: NATIVE_SOL, amount: 1.5 }]);
  assert.equal(activity.failed, true);
});

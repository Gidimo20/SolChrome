import test from 'node:test';
import assert from 'node:assert/strict';
import { isSolanaAddress } from './solana';

test('accepts real mints and rejects everything else', () => {
  for (const good of ['So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', '11111111111111111111111111111111']) {
    assert.equal(isSolanaAddress(good), true, good);
  }
  for (const bad of ['', 'notamint', 'O0Il'.repeat(10), 'z'.repeat(44), '2'.repeat(32), null]) {
    assert.equal(isSolanaAddress(bad), false, String(bad));
  }
});

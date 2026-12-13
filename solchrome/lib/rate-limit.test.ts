import test from 'node:test';
import assert from 'node:assert/strict';
import { takeToken } from './rate-limit';

test('requests over the limit are refused until the window resets', () => {
  assert.equal(takeToken('a', 2, 1000, 0).allowed, true);
  assert.equal(takeToken('a', 2, 1000, 10).allowed, true);
  assert.equal(takeToken('a', 2, 1000, 20).allowed, false);
  assert.equal(takeToken('b', 2, 1000, 20).allowed, true);
  assert.equal(takeToken('a', 2, 1000, 1001).allowed, true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { takeSharedToken } from './shared-limit';

test('uses the shared count, and falls back to memory when it is unreachable', async context => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test';
  process.env.UPSTASH_REDIS_REST_TOKEN = 't';
  const fetchMock = context.mock.method(globalThis, 'fetch', async () => Response.json([{ result: 3 }, { result: 1 }]));
  assert.equal((await takeSharedToken('x', 2, 60_000)).allowed, false);
  assert.equal((await takeSharedToken('x', 3, 60_000)).allowed, true);
  fetchMock.mock.mockImplementation(async () => { throw new Error('down'); });
  assert.equal((await takeSharedToken('y', 1, 60_000)).allowed, true);
  assert.equal((await takeSharedToken('y', 1, 60_000)).allowed, false);
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

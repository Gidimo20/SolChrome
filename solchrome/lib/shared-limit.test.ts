import test from 'node:test';
import assert from 'node:assert/strict';
import { takeSharedToken } from './shared-limit';

test('uses the shared count, and falls back to memory when it is unreachable', async context => {
  process.env.SUPABASE_URL = 'https://db.test';
  process.env.SUPABASE_ANON_KEY = 'k';
  context.mock.method(console, 'error', () => {});
  const bodies: string[] = [];
  const fetchMock = context.mock.method(globalThis, 'fetch', async (_url: unknown, init?: RequestInit) => { bodies.push(String(init?.body)); return Response.json(3); });
  assert.equal((await takeSharedToken('203.0.113.9', 2, 60_000)).allowed, false);
  assert.equal((await takeSharedToken('203.0.113.9', 3, 60_000)).allowed, true);
  assert.ok(bodies.every(body => !body.includes('203.0.113.9')), 'the address is hashed before it is sent');

  fetchMock.mock.mockImplementation(async () => new Response('{}', { status: 404 }));
  assert.equal((await takeSharedToken('y', 1, 60_000)).allowed, true);
  assert.equal((await takeSharedToken('y', 1, 60_000)).allowed, false);
  assert.equal(fetchMock.mock.callCount(), 3, 'a failing database is not asked again straight away');
});

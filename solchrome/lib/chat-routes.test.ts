import test, { beforeEach, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST as signIn, GET as whoAmI } from '../app/api/chat/auth/route';
import { POST as post } from '../app/api/chat/route';
import { POST as react } from '../app/api/chat/reaction/route';
import { POST as report } from '../app/api/chat/report/route';

const id = '11111111-1111-4111-8111-111111111111';
const request = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest('https://site.test/api/chat' + path, { method: 'POST', body: JSON.stringify(body), headers });
const cookies = (response: Response) => response.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; ');

beforeEach(() => {
  Object.assign(process.env, { SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'anon', CHAT_REQUIRE_SIGN_IN: 'true' });
});

// Behaves like Supabase Auth: one valid code, and refresh tokens that work once.
function fakeSupabase(context: TestContext) {
  const state = { access: '', refresh: '', issued: 0, sentTo: '', writes: [] as Array<{ path: string; body: any; auth: string | null }> };
  const issue = () => { state.issued += 1; state.access = 'a' + state.issued; state.refresh = 'r' + state.issued; return Response.json({ access_token: state.access, refresh_token: state.refresh }); };
  context.mock.method(globalThis, 'fetch', async (input: string | URL, init: RequestInit = {}) => {
    const path = String(input).replace('https://db.test', '');
    const body = init.body ? JSON.parse(String(init.body)) : null;
    const auth = new Headers(init.headers).get('authorization');
    if (path === '/auth/v1/otp') { state.sentTo = body.email; return Response.json({}); }
    if (path === '/auth/v1/verify') return body.token === '123456' ? issue() : Response.json({}, { status: 403 });
    if (path === '/auth/v1/token?grant_type=refresh_token') return body.refresh_token === state.refresh ? issue() : Response.json({}, { status: 400 });
    if (path === '/auth/v1/user') return auth === 'Bearer ' + state.access ? Response.json({ id: 'user-1', email: 'a@b.co' }) : Response.json({}, { status: 401 });
    if (init.method !== 'POST') return Response.json([]);
    state.writes.push({ path, body, auth });
    return Response.json([{ id }], { status: 201 });
  });
  return state;
}

test('email sign-in: send a code, verify it, post as that person, sign out', async context => {
  const db = fakeSupabase(context);
  assert.equal((await post(request('', { id, content: 'hi' }))).status, 401);
  assert.equal((await signIn(request('/auth', { action: 'send', email: 'a@b.co' }))).status, 200);
  assert.equal(db.sentTo, 'a@b.co');
  assert.equal((await signIn(request('/auth', { action: 'verify', email: 'a@b.co', code: '000000' }))).status, 400);
  const verified = await signIn(request('/auth', { action: 'verify', email: 'a@b.co', code: '123456' }));
  assert.ok(verified.headers.getSetCookie().every(cookie => /HttpOnly/i.test(cookie)));
  const cookie = cookies(verified);
  const me = await (await whoAmI(new NextRequest('https://site.test/api/chat/auth', { headers: { cookie } }))).json();
  assert.deepEqual(me, { required: true, signedIn: true, email: 'a@b.co' });
  assert.equal((await post(request('', { id, content: 'hi' }, { cookie }))).status, 201);
  assert.equal(db.writes.at(-1)!.auth, 'Bearer a1');
  assert.match(cookies(await signIn(request('/auth', { action: 'signout' }))), /sc_access=; sc_refresh=/);
});

test('a renewed session is kept even when the post is refused', async context => {
  const db = fakeSupabase(context);
  db.refresh = 'old';
  const refused = await post(request('', { id, content: '' }, { cookie: 'sc_refresh=old' }));
  assert.equal(refused.status, 400);
  const again = await post(request('', { id, content: 'hi' }, { cookie: cookies(refused) }));
  assert.equal(again.status, 201);
});

test('a guest cannot report twice by inventing a new browser ID', async context => {
  process.env.CHAT_REQUIRE_SIGN_IN = '';
  const db = fakeSupabase(context);
  for (const [userKey, ip] of [['one', '1.1.1.1'], ['two', '1.1.1.1'], ['three', '2.2.2.2']]) {
    assert.equal((await report(request('/report', { messageId: id, userKey }, { 'x-real-ip': ip }))).status, 200);
  }
  const [first, second, third] = db.writes.map(write => write.body.p_reporter);
  assert.equal(first, second);
  assert.notEqual(first, third);
  assert.ok(!first.includes('1.1.1.1'));
});

test('visitors are not shown database errors', async context => {
  process.env.CHAT_REQUIRE_SIGN_IN = '';
  context.mock.method(globalThis, 'fetch', async () => Response.json({ message: 'row-level security policy' }, { status: 403 }));
  const response = await post(request('', { id, content: 'hi' }));
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error, 'Your message could not be posted right now.');
});

test('a reaction can be set and taken back', async context => {
  process.env.CHAT_REQUIRE_SIGN_IN = '';
  const db = fakeSupabase(context);
  for (const reaction of ['like', 'none']) assert.equal((await react(request('/reaction', { messageId: id, userKey: 'u', reaction }))).status, 200);
  assert.deepEqual(db.writes.map(write => write.path), ['/rest/v1/rpc/set_reaction', '/rest/v1/rpc/clear_reaction']);
  assert.equal((await react(request('/reaction', { messageId: id, userKey: 'u', reaction: 'love' }))).status, 400);
});

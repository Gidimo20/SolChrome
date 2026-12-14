import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as run } from '../app/api/alerts/run/route';
import { POST as create } from '../app/api/alerts/route';
import { POST as webhook } from '../app/api/telegram/route';
import { SOLANA_USDC_MINT } from './arbitrage';

Object.assign(process.env, {
  SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service', TELEGRAM_BOT_TOKEN: 'bot',
  TELEGRAM_BOT_USERNAME: 'name', TELEGRAM_WEBHOOK_SECRET: 'hook', CRON_SECRET: 'cron',
});

test('the scheduled check and the bot refuse callers without the secret', async () => {
  assert.equal((await run(new NextRequest('https://site.test/api/alerts/run'))).status, 401);
  for (const authorization of ['Bearer nope', 'Bearer croñ']) {
    assert.equal((await run(new NextRequest('https://site.test/api/alerts/run', { headers: { authorization } }))).status, 401);
  }
  const forged = new NextRequest('https://site.test/api/telegram', { method: 'POST', body: '{}', headers: { 'x-telegram-bot-api-secret-token': 'bad' } });
  assert.equal((await webhook(forged)).status, 401);
});

type Row = { code: string; chat_id: string | null; config: unknown; above: Record<string, boolean>; created_at: string };

// Stands in for the alerts table, Telegram, CoinGecko and Jupiter. Only the network is fake.
function world(context: TestContext) {
  const state = { rows: [] as Row[], messages: [] as Array<{ chat_id: string; text: string }>, sellPrice: 110, telegram: 200 };
  context.mock.method(globalThis, 'fetch', async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const body = init.body ? JSON.parse(String(init.body)) : null;
    if (url.host === 'api.telegram.org') {
      if (state.telegram === 200) state.messages.push(body);
      return Response.json({}, { status: state.telegram });
    }
    if (url.host === 'db.test') {
      const is = (row: Row) => [...url.searchParams].every(([key, rule]) => {
        if (!['code', 'chat_id', 'created_at'].includes(key)) return true;
        const value = row[key as 'code' | 'chat_id' | 'created_at'];
        return rule === 'is.null' ? value === null : rule === 'not.is.null' ? value !== null : rule.startsWith('lt.') ? value! < rule.slice(3) : value === rule.slice(3);
      });
      if (init.method === 'POST') state.rows.push({ chat_id: null, above: {}, created_at: new Date().toISOString(), ...body });
      if (init.method === 'PATCH') state.rows.filter(is).forEach(row => Object.assign(row, body));
      if (init.method === 'DELETE') state.rows = state.rows.filter(row => !is(row));
      return Response.json(state.rows.filter(is));
    }
    // 1,000 USDC buys 10 tokens on Raydium, and Orca pays state.sellPrice for each.
    if (url.host === 'api.jup.ag') {
      const dexes = url.searchParams.get('dexes')!;
      const buying = url.searchParams.get('inputMint') === SOLANA_USDC_MINT;
      if (buying && dexes.startsWith('Raydium')) return Response.json({ outAmount: '10000000' });
      if (!buying && dexes.startsWith('Whirlpool')) return Response.json({ outAmount: String(state.sellPrice * Number(url.searchParams.get('amount'))) });
      return Response.json({ error: 'No routes found' }, { status: 400 });
    }
    return Response.json({}, { status: 404 });
  });
  return state;
}

const say = (text: string) => webhook(new NextRequest('https://site.test/api/telegram', {
  method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'hook' },
  body: JSON.stringify({ message: { chat: { id: 7, type: 'private' }, text } }),
}));
const check = async () => (await run(new NextRequest('https://site.test/api/alerts/run', { headers: { authorization: 'Bearer cron' } }))).json();
async function subscribe() {
  const response = await create(new NextRequest('https://site.test/api/alerts', { method: 'POST', body: JSON.stringify({
    assets: [{ mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP' }], size: 1000, minimum: 1, cost: 0.05,
  }) }));
  const { link } = await response.json();
  assert.match(link, /^https:\/\/t\.me\/name\?start=[\w-]{32}$/);
  await say('/start ' + link.split('start=')[1]);
}

test('Telegram alerts: subscribe, one alert per crossing, then /stop', async context => {
  const now = world(context);
  now.sellPrice = 105;
  await subscribe();
  assert.match(now.messages[0].text, /Alerts are on/);

  assert.deepEqual(await check(), { subscriptions: 1, checked: 1, sent: 1 });
  assert.equal(now.messages[1].chat_id, '7');
  assert.match(now.messages[1].text, /JUP\nEstimated net \$49\.95 on \$1000\nBuy on Raydium\nSell on Orca/);
  assert.equal((await check()).sent, 0, 'still above, so no repeat');

  now.sellPrice = 100;
  assert.equal((await check()).sent, 0, 'dropped below');
  now.sellPrice = 105;
  assert.equal((await check()).sent, 1, 'crossed again');

  await say('/stop');
  assert.equal(now.rows.length, 0);
});

test('someone who blocks the bot is removed instead of retried forever', async context => {
  const now = world(context);
  now.sellPrice = 105;
  await subscribe();
  now.telegram = 403;
  assert.deepEqual(await check(), { subscriptions: 1, checked: 1, sent: 0 });
  assert.equal(now.rows.length, 0);
});

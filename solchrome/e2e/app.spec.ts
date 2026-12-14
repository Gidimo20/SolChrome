import { expect, test, type Page } from '@playwright/test';
import { PublicKey, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { NATIVE_SOL } from '../lib/wallet';

const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

// Every API call is answered here, so the tests need no keys and no network providers.
const answers: Record<string, unknown> = {
  alerts: { available: false },
  wallet: { activity: [{ signature: 'sig', type: 'swap', source: 'jupiter', timestamp: null, failed: false, changes: [{ mint, amount: 5 }] }], symbols: { [mint]: 'JUP' }, next: null },
  price: { price: 57.5 },
  overview: { tokens: [
    { id: 'solana', mint: NATIVE_SOL, name: 'Solana', symbol: 'SOL', image: null, priceUsd: 57.5, change24hPct: -1, marketCapUsd: 3e10, volume24hUsd: 1e9, week: [1, 2, 3] },
    { id: 'jupiter-exchange-solana', mint, name: 'Jupiter', symbol: 'JUP', image: null, priceUsd: 0.2, change24hPct: 12, marketCapUsd: null, volume24hUsd: 5e7, week: [3, 2, 1] },
  ] },
  holdings: { count: 2, totalUsd: 100, leftOut: 1, holdings: [
    { mint, amount: 500, name: 'Jupiter', symbol: 'JUP', image: null, coinId: 'jupiter-exchange-solana', valueUsd: 100, thin: false },
    { mint: 'scam', amount: 3, name: 'Free Money', symbol: 'FREE', image: null, coinId: null, valueUsd: 9_000_000, thin: true },
  ] },
  'token-search': { warnings: [], rwaTokens: [], pools: [
    { mint: 'copycat', name: 'Jupiter', symbol: 'JUP', coingeckoId: null, liquidityUsd: 9_000_000, volume24hUsd: 1 },
    { mint, name: 'Jupiter', symbol: 'JUP', coingeckoId: 'jupiter-exchange-solana', liquidityUsd: 1000, volume24hUsd: 1 },
  ] },
  token: { name: 'Jupiter', symbol: 'JUP', image: null, coingeckoId: 'jupiter-exchange-solana', priceUsd: 0.2, change24hPct: 1, volume24hUsd: 1000, liquidityUsd: 2000, marketCapUsd: 3000 },
  chart: { points: [{ time: 1, price: 1 }, { time: 2, price: 2 }] },
  trending: { coins: [] },
  markets: { markets: [], spread: null },
  'asset-markets': { estimate: null, warnings: ['No second DEX has a route to sell this token, so there is nothing to compare.'] },
  rugcheck: { mint, source: 'On-chain only', token: { mintAuthority: null, freezeAuthority: null }, risks: [], topHolders: [] },
  whales: {
    thresholdUsd: 100000,
    alerts: [false, true].map(twoWay => ({
      wallet: twoWay ? 'bot' : 'holder', label: twoWay ? 'Bot wallet' : 'Real wallet', walletTags: [], direction: 'BUY',
      tokenName: 'Jupiter', tokenSymbol: 'JUP', tokenAddress: mint, totalUsd: 200000, tradeCount: 1, twoWay, signature: 'sig', timestamp: null, venue: 'Orca',
    })),
  },
};

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const name = new URL(route.request().url()).pathname.replace('/api/', '');
    return route.fulfill(name in answers ? { json: answers[name] } : { status: 502, json: { error: 'Unavailable in tests.' } });
  });
});

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test('the landing page leads into the app', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Open the app' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
});

for (const [path, heading] of [['/app', 'Overview'], ['/arbitrage', 'Arbitrage'], ['/markets', 'Markets'], ['/whales', 'Whale activity'], ['/scanner', 'Token scanner'], ['/community', 'Community'], ['/terms', 'Terms of use'], ['/status', 'Status']]) {
  test(path + ' loads and fits the screen', async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await noSidewaysScroll(page);
  });
}

test('the theme choice survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/app');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('a watched token is still on the watchlist after a reload', async ({ page }) => {
  await page.goto('/token/' + mint);
  await page.getByRole('button', { name: '☆ Watch' }).click();
  await page.goto('/arbitrage');
  await page.reload();
  await expect(page.getByRole('link', { name: /JUP/ }).first()).toBeVisible();
});

test('two-way wallets are hidden until asked for', async ({ page }) => {
  await page.goto('/whales');
  await expect(page.getByText('Real wallet')).toBeVisible();
  await expect(page.getByText('Bot wallet')).toHaveCount(0);
  await page.getByRole('checkbox').check();
  await expect(page.getByText('Bot wallet')).toBeVisible();
});

test('an on-chain only scan says what was not checked', async ({ page }) => {
  await page.goto('/scanner');
  await page.getByLabel('Token mint address').fill(mint);
  await page.getByRole('button', { name: 'Scan' }).click();
  await expect(page.getByText('RugCheck did not answer')).toBeVisible();
});

test('an invalid mint is not found', async ({ page }) => {
  const response = await page.goto('/token/nonsense');
  expect(response?.status()).toBe(404);
});

test('wallet history shows what the wallet gained', async ({ page }) => {
  await page.goto('/wallet/' + mint);
  await expect(page.getByRole('heading', { level: 1, name: 'Wallet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'JUP', exact: true })).toBeVisible();
  await expect(page.getByText('$100.00', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('price not trusted')).toBeVisible();
  await expect(page.getByText('$9,000,000')).toHaveCount(0);
  await noSidewaysScroll(page);
});

test('guests can read the chat but must sign in to post', async ({ page }) => {
  await page.route('**/api/chat', route => route.fulfill({ json: { messages: [] } }));
  await page.route('**/api/chat/auth', route => route.fulfill({ json: { required: true, signedIn: false } }));
  await page.goto('/community');
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Post', exact: true })).toHaveCount(0);
});

const winning = { estimate: { buyVenue: 'Raydium', sellVenue: 'Orca', tradeSizeUsd: 1000, grossProfitUsd: 5, grossProfitPct: 0.5, networkCostUsd: 2, estimatedNetProfitUsd: 3, priceImpactPct: null } };
const watching = (minimum: number) => JSON.stringify({ assets: [{ mint, name: 'Jupiter', symbol: 'JUP' }], settings: { size: 1000, minimum, seconds: 120, cost: 0.05 } });

test('typing in watchlist settings scans once, and an emptied box changes nothing', async ({ page }) => {
  const sizes: string[] = [];
  await page.route('**/api/asset-markets*', route => {
    sizes.push(new URL(route.request().url()).searchParams.get('tradeSizeUsd')!);
    return route.fulfill({ json: winning });
  });
  await page.addInitScript(saved => localStorage.setItem('solchrome-watchlist', saved), watching(50));
  await page.goto('/arbitrage');
  await expect(page.getByText('Below your threshold')).toBeVisible();
  sizes.length = 0;
  const size = page.getByLabel('Trade size (USDC)').first();
  await size.fill('');
  await size.pressSequentially('2500', { delay: 50 });
  expect(sizes).toEqual([]);
  await size.press('Enter');
  await expect.poll(() => sizes).toEqual(['2500']);
  const minimum = page.getByLabel(/Alert when net profit/);
  await minimum.fill('');
  await minimum.blur();
  await expect(minimum).toHaveValue('50');
  await expect(page.getByText('Below your threshold')).toBeVisible();
});

test('an alert still arrives where only service workers may notify, as on Android', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  await page.route('**/api/asset-markets*', route => route.fulfill({ json: winning }));
  await page.addInitScript(saved => {
    localStorage.setItem('solchrome-watchlist', saved);
    const refuse = class { constructor() { throw new TypeError('Illegal constructor'); } };
    Object.defineProperty(refuse, 'permission', { value: 'granted' });
    Object.assign(window, { Notification: refuse });
  }, watching(1));
  await page.goto('/arbitrage');
  await expect(page.getByText('Above your threshold')).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const worker = await navigator.serviceWorker.getRegistration();
    return (await worker?.getNotifications())?.map(item => item.title + ' / ' + item.body) || [];
  })).toEqual(['SolChrome: JUP / Estimated net $3.00 on $1,000.00']);
});

test('an estimate is removed when it can no longer be refreshed', async ({ page }) => {
  await page.clock.install();
  let up = true;
  await page.route('**/api/asset-markets*', route => up ? route.fulfill({ json: winning }) : route.fulfill({ status: 502, json: { error: 'Quotes are down.' } }));
  await page.goto('/token/' + mint);
  await expect(page.getByText('$3.00 net')).toBeVisible();
  up = false;
  await page.clock.runFor(61_000);
  await expect(page.getByText('Quotes are down.')).toBeVisible();
  await expect(page.getByText('$3.00 net')).toHaveCount(0);
});

test('the landing page has a full footer, live estimate and fits the screen', async ({ page }) => {
  await page.route('**/api/asset-markets*', route => route.fulfill({ json: winning }));
  await page.goto('/');
  for (const name of ['Product', 'Resources', 'Legal', 'Community']) await expect(page.getByRole('contentinfo').getByRole('navigation', { name })).toBeVisible();
  await expect(page.getByLabel('Live estimate').getByText('$3.00')).toBeVisible();
  await noSidewaysScroll(page);
});

test('the landing estimate disappears when prices cannot be read', async ({ page }) => {
  await page.route('**/api/asset-markets*', route => route.fulfill({ status: 502, json: { error: 'Quotes are down.' } }));
  await page.goto('/');
  await expect(page.getByText('Prices could not be read just now')).toBeVisible();
});

test('search puts the listed token above a copycat with a bigger pool', async ({ page }) => {
  await page.goto('/app');
  const box = page.getByRole('combobox', { name: 'Find a token or wallet' });
  await box.fill('jup');
  await expect(page.getByRole('option').nth(1)).toContainText('Not listed on CoinGecko');
  await box.press('Enter');
  await expect(page).toHaveURL('/token/' + mint);
});

test('an address can be opened as a wallet from search', async ({ page }) => {
  await page.goto('/app');
  const box = page.getByRole('combobox', { name: 'Find a token or wallet' });
  await box.fill(mint);
  await box.press('ArrowDown');
  await box.press('Enter');
  await expect(page).toHaveURL('/wallet/' + mint);
});

test('the overview feed can show only price moves, and fits the screen', async ({ page }) => {
  await page.goto('/app');
  const feed = page.locator('.feed');
  await expect(feed.getByText('Bought $200K JUP')).toBeVisible();
  await feed.getByRole('button', { name: 'Price moves' }).click();
  await expect(feed.getByText('JUP +12.00%')).toBeVisible();
  await expect(feed.getByText('Bought $200K JUP')).toHaveCount(0);
  await expect(page.locator('.heat-tile:visible')).toHaveCount(2);
  await noSidewaysScroll(page);
});

test('connecting a wallet only reads its address, and can be undone', async ({ page }) => {
  await page.addInitScript(address => {
    const calls: string[] = [];
    // Records everything the page touches on the wallet.
    const solana = new Proxy({ connect: async () => ({ publicKey: address }), disconnect: async () => {} } as Record<string, unknown>, { get: (target, name) => { calls.push(String(name)); return target[String(name)]; } });
    Object.assign(window, { phantom: { solana }, walletCalls: calls });
  }, mint);
  await page.goto('/app');
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await page.getByRole('button', { name: /Phantom/ }).click();
  await expect(page).toHaveURL('/wallet/' + mint);
  await expect(page.locator('.tag', { hasText: 'Your wallet' })).toBeVisible();
  await page.getByRole('button', { name: /^Wallet JUPyi/ }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('button', { name: 'Connect wallet' })).toBeVisible();
  const calls = await page.evaluate(() => (window as unknown as { walletCalls: string[] }).walletCalls);
  expect(calls.filter(name => !['connect', 'disconnect', 'publicKey'].includes(name))).toEqual([]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Connect wallet' })).toBeVisible();
});

test('a refused wallet request says so and connects nothing', async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { solflare: { connect: async () => { throw new Error('User rejected'); } } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await page.getByRole('button', { name: /Solflare/ }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'The request was closed in Solflare.' })).toBeVisible();
});

test('like, dislike and report each have their own colour', async ({ page }) => {
  await page.route('**/api/chat', route => route.fulfill({ json: { messages: [{ id: 'm1', author_name: 'Ada', content: 'Hello', created_at: '2026-12-01T10:00:00Z', reactions: { like: 2, dislike: 1 } }] } }));
  await page.goto('/community');
  const colour = (name: string) => page.getByRole('button', { name }).evaluate(button => getComputedStyle(button).color);
  expect(new Set([await colour('Like 2'), await colour('Dislike 1'), await colour('Report')]).size).toBe(3);
  await noSidewaysScroll(page);
});

// A chat server that remembers one person's vote and can be slow or broken.
async function fakeChat(page: Page, options: { delayMs?: number; fails?: boolean } = {}) {
  const sent: string[] = [];
  let vote = 'none';
  await page.route('**/api/chat', route => route.fulfill({ json: { messages: [{ id: 'm1', author_name: 'Ada', content: 'Hello', created_at: '2026-12-01T10:00:00Z', reactions: { like: 2 + Number(vote === 'like'), dislike: 1 + Number(vote === 'dislike') } }] } }));
  await page.route('**/api/chat/reaction', async route => {
    const reaction = route.request().postDataJSON().reaction;
    sent.push(reaction);
    await new Promise(done => setTimeout(done, options.delayMs || 0));
    if (options.fails) return route.fulfill({ status: 502, json: { error: 'Could not save reaction.' } });
    vote = reaction;
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto('/community');
  return sent;
}

test('a like shows at once, stays after a reload, and can be undone', async ({ page }) => {
  await fakeChat(page, { delayMs: 1500 });
  await page.getByRole('button', { name: 'Like 2' }).click();
  await expect(page.getByRole('button', { name: 'Like 3', pressed: true })).toBeVisible({ timeout: 700 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem('solchrome-chat-votes'))).toContain('like');
  await page.reload();
  await page.getByRole('button', { name: 'Like 3', pressed: true }).click();
  await expect(page.getByRole('button', { name: 'Like 2', pressed: false })).toBeVisible({ timeout: 700 });
});

test('quick presses end on the last choice', async ({ page }) => {
  const sent = await fakeChat(page, { delayMs: 1500 });
  await page.getByRole('button', { name: /^Like/ }).click();
  await page.getByRole('button', { name: /^Dislike/ }).click();
  await page.getByRole('button', { name: /^Like/ }).click();
  await page.getByRole('button', { name: /^Dislike/ }).click();
  await expect.poll(() => sent.at(-1)).toBe('dislike');
  await page.waitForTimeout(2000);
  await expect(page.getByRole('button', { name: 'Dislike 2', pressed: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Like 2', pressed: false })).toBeVisible();
  expect(sent).toEqual(['like', 'dislike']);
});

test('a like that cannot be saved is taken back and explained', async ({ page }) => {
  await fakeChat(page, { fails: true });
  await page.getByRole('button', { name: 'Like 2' }).click();
  await expect(page.locator('.chat-message').getByText('Could not save reaction.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Like 2', pressed: false })).toBeVisible();
});

test('report answers on the message and cannot be sent twice', async ({ page }) => {
  await fakeChat(page);
  await page.route('**/api/chat/report', route => route.fulfill({ json: { ok: true } }));
  await page.getByRole('button', { name: 'Report', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reported' })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Reported' })).toBeDisabled();
});

const connectedPhantom = (address: string) => {
  localStorage.setItem('solchrome-wallet', JSON.stringify({ address, wallet: 'Phantom' }));
  const sent: number[] = [];
  Object.assign(window, { sent, phantom: { solana: { connect: async () => ({ publicKey: address }), signAndSendTransaction: async () => { sent.push(1); return { signature: '5'.repeat(88) }; } } } });
};
const sentCount = (page: Page) => page.evaluate(() => (window as unknown as { sent: number[] }).sent.length);
const prepared = (payer: string) => Buffer.from(new VersionedTransaction(new TransactionMessage({ payerKey: new PublicKey(payer), recentBlockhash: payer, instructions: [] }).compileToV0Message()).serialize()).toString('base64');

test('a profitable route is traded only when pressed, then followed until confirmed', async ({ page }) => {
  await page.route('**/api/asset-markets*', route => route.fulfill({ json: winning }));
  await page.route('**/api/trade*', route => route.fulfill({ json: route.request().method() === 'POST' ? { transaction: prepared(mint), minimumReceivedUsd: 1002.1 } : { status: 'confirmed' } }));
  await page.addInitScript(connectedPhantom, mint);
  await page.goto('/token/' + mint);
  const button = page.getByRole('button', { name: 'Make this trade' });
  await expect(button).toBeEnabled();
  expect(await sentCount(page)).toBe(0);
  await button.click();
  await expect(page.getByText('Confirmed. Both swaps went through.')).toBeVisible({ timeout: 10_000 });
  expect(await sentCount(page)).toBe(1);
  await noSidewaysScroll(page);
});

test('a prepared trade paid for by another wallet is never offered for signing', async ({ page }) => {
  await page.route('**/api/asset-markets*', route => route.fulfill({ json: winning }));
  await page.route('**/api/trade', route => route.fulfill({ json: { transaction: prepared(NATIVE_SOL), minimumReceivedUsd: 1002.1 } }));
  await page.addInitScript(connectedPhantom, mint);
  await page.goto('/token/' + mint);
  await page.getByRole('button', { name: 'Make this trade' }).click();
  await expect(page.getByText('does not match your wallet')).toBeVisible();
  expect(await sentCount(page)).toBe(0);
});

test('a losing route cannot be traded', async ({ page }) => {
  await page.route('**/api/asset-markets*', route => route.fulfill({ json: { estimate: { ...winning.estimate, estimatedNetProfitUsd: -1 } } }));
  await page.addInitScript(connectedPhantom, mint);
  await page.goto('/token/' + mint);
  await expect(page.getByRole('button', { name: 'Make this trade' })).toBeDisabled();
});

test('the scoreboard shows how many gaps survived, and says so when it is off', async ({ page }) => {
  await page.route('**/api/reality-check', route => route.fulfill({ json: { configured: true, windowHours: 24, checks: 12, tokens: 4, profitable: 1, medianGapUsd: 4.2, medianNetUsd: -1.3 } }));
  await page.goto('/arbitrage');
  await expect(page.getByText('Gaps checked')).toBeVisible();
  await expect(page.getByText('of 12')).toBeVisible();
  await page.unroute('**/api/reality-check');
  await page.route('**/api/reality-check', route => route.fulfill({ json: { configured: false } }));
  await page.reload();
  await expect(page.getByText('The scoreboard is not switched on for this site yet.')).toBeVisible();
});

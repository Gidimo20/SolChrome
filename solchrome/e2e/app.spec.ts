import { expect, test, type Page } from '@playwright/test';

const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

// Every API call is answered here, so the tests need no keys and no network providers.
const answers: Record<string, unknown> = {
  alerts: { available: false },
  wallet: { activity: [{ signature: 'sig', type: 'swap', source: 'jupiter', timestamp: null, failed: false, changes: [{ mint, amount: 5 }] }], symbols: { [mint]: 'JUP' }, next: null },
  price: { price: 57.5 },
  token: { name: 'Jupiter', symbol: 'JUP', image: null, coingeckoId: 'jupiter-exchange-solana', priceUsd: 0.2, change24hPct: 1, volume24hUsd: 1000, liquidityUsd: 2000, marketCapUsd: 3000 },
  chart: { points: [{ time: 1, price: 1 }, { time: 2, price: 2 }] },
  trending: { coins: [] },
  markets: { markets: [], spread: null },
  'asset-markets': { markets: [], warnings: ['No fresh exchange listing was found for this exact token.'] },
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
  // No real price stream in tests.
  await page.routeWebSocket(/binance/, () => {});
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
  await expect(page.getByRole('heading', { level: 1, name: 'Wallet history' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'JUP', exact: true })).toBeVisible();
  await noSidewaysScroll(page);
});

test('the live Binance price replaces the polled one', async ({ page }) => {
  await page.routeWebSocket(/solusdt/, socket => socket.send(JSON.stringify({ c: '61.25' })));
  await page.goto('/app');
  await expect(page.getByRole('banner').getByText('$61.25')).toBeVisible();
});

test('guests can read the chat but must sign in to post', async ({ page }) => {
  await page.route('**/api/chat', route => route.fulfill({ json: { messages: [] } }));
  await page.route('**/api/chat/auth', route => route.fulfill({ json: { required: true, signedIn: false } }));
  await page.goto('/community');
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Post', exact: true })).toHaveCount(0);
});

const winning = { executionEstimate: { buyExchange: 'A', sellExchange: 'B', tradeSizeUsd: 1000, grossProfitUsd: 5, grossProfitPct: 0.5, estimatedNetProfitUsd: 3, feeBps: 10 } };
const watching = (minimum: number) => JSON.stringify({ assets: [{ mint, name: 'Jupiter', symbol: 'JUP', coinId: 'jup' }], settings: { size: 1000, minimum, seconds: 120, fee: 10 } });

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
  const size = page.getByLabel('Trade size (USD)').first();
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
  await page.route('**/api/asset-markets*', route => up ? route.fulfill({ json: { ...winning, markets: [] } }) : route.fulfill({ status: 502, json: { error: 'Exchanges are down.' } }));
  await page.goto('/token/' + mint);
  await expect(page.getByText('$3.00 net')).toBeVisible();
  up = false;
  await page.clock.runFor(61_000);
  await expect(page.getByText('Exchanges are down.')).toBeVisible();
  await expect(page.getByText('$3.00 net')).toHaveCount(0);
});

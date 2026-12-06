const SOL_MINT = 'So11111111111111111111111111111111111111112';

export async function getSolPrice(): Promise<{ price: number; source: string }> {
  const key = process.env.BIRDEYE_API_KEY;
  if (key) {
    try {
      const url = new URL('https://public-api.birdeye.so/defi/price');
      url.searchParams.set('address', SOL_MINT);
      const response = await fetch(url, {
        headers: { 'X-API-KEY': key, 'x-chain': 'solana', accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const json = await response.json();
        const price = Number(json?.data?.value);
        if (Number.isFinite(price) && price > 0) return { price, source: 'Birdeye' };
      }
    } catch { /* fall through to CoinGecko */ }
  }

  const backupKey = process.env.COINGECKO_PRO_API_KEY;
  const url = new URL(backupKey ? 'https://pro-api.coingecko.com/api/v3/simple/price' : 'https://api.coingecko.com/api/v3/simple/price');
  url.searchParams.set('ids', 'solana');
  url.searchParams.set('vs_currencies', 'usd');
  const headers: Record<string, string> = { accept: 'application/json' };
  if (backupKey) headers['x-cg-pro-api-key'] = backupKey;
  const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Birdeye and CoinGecko price feeds are unavailable. Check API credentials and provider status.');
  const json = await response.json();
  const price = Number(json?.solana?.usd);
  if (!Number.isFinite(price) || price <= 0) throw new Error('Price providers returned an invalid SOL price.');
  return { price, source: 'CoinGecko fallback' };
}

export async function getBirdeyeTokenPrice(mint: string): Promise<number | null> {
  const key = process.env.BIRDEYE_API_KEY;
  if (!key) return null;
  try {
    const url = new URL('https://public-api.birdeye.so/defi/price');
    url.searchParams.set('address', mint);
    const response = await fetch(url, {
      headers: { 'X-API-KEY': key, 'x-chain': 'solana', accept: 'application/json' },
      cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const json = await response.json();
    const price = Number(json?.data?.value);
    return Number.isFinite(price) && price > 0 ? price : null;
  } catch { return null; }
}

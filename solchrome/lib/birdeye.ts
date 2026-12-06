const SOL_MINT = 'So11111111111111111111111111111111111111112';

export async function getSolPrice(): Promise<{ price: number; source: string }> {
  const key = process.env.BIRDEYE_API_KEY;
  if (key) {
    try {
      const response = await fetch(`https://public-api.birdeye.so/defi/price?address=${SOL_MINT}`, {
        headers: { 'X-API-KEY': key, 'x-chain': 'solana' }, cache: 'no-store',
      });
      if (response.ok) {
        const json = await response.json();
        const price = Number(json?.data?.value);
        if (Number.isFinite(price) && price > 0) return { price, source: 'Birdeye' };
      }
    } catch { /* try the backup provider below */ }
  }
  const backupKey = process.env.COINGECKO_PRO_API_KEY;
  const url = new URL('https://pro-api.coingecko.com/api/v3/simple/price');
  url.searchParams.set('ids', 'solana');
  url.searchParams.set('vs_currencies', 'usd');
  const headers: Record<string, string> = {};
  if (backupKey) headers['x-cg-pro-api-key'] = backupKey;
  const response = await fetch(url, { headers, cache: 'no-store' });
  if (!response.ok) throw new Error('Birdeye and CoinGecko price feeds are unavailable. Check server API keys.');
  const json = await response.json();
  const price = Number(json?.solana?.usd);
  if (!Number.isFinite(price) || price <= 0) throw new Error('Price providers returned an invalid SOL price.');
  return { price, source: 'CoinGecko fallback' };
}

const base = () => process.env.COINGECKO_PRO_API_KEY ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const headers = (): Record<string, string> => { const key = process.env.COINGECKO_PRO_API_KEY; return key ? { 'x-cg-pro-api-key': key } : {}; };

export async function getCoinGeckoSolPrice(): Promise<number> {
  const url = new URL(base() + '/simple/price');
  url.searchParams.set('ids', 'solana'); url.searchParams.set('vs_currencies', 'usd');
  const response = await fetch(url, { headers: headers(), cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('CoinGecko SOL price unavailable.');
  const data = await response.json(); const price = Number(data?.solana?.usd);
  if (!Number.isFinite(price) || price <= 0) throw new Error('CoinGecko returned an invalid SOL price.');
  return price;
}

export async function getCoinGeckoTrending() {
  const response = await fetch(base() + '/search/trending', { headers: headers(), next: { revalidate: 60 }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('CoinGecko trending feed unavailable.');
  const data = await response.json();
  return (data.coins || []).map((entry: any) => entry.item).filter(Boolean);
}

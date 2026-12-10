import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export type SolMarketSnapshot = { price:number; change24h:number; volume24h:number; marketCap:number; sparkline:number[]; sourceUpdatedAt:string };
let cached: SolMarketSnapshot | null = null;
let lastFetch = 0;
let failures = 0;
let retryAfter = 0;
let pending: Promise<SolMarketSnapshot> | null = null;
const FRESH_MS = 12_000;
const MAX_BACKOFF_MS = 5 * 60_000;

async function fetchSnapshot(): Promise<SolMarketSnapshot> {
  const url = coinGeckoUrl('/coins/markets?vs_currency=usd&ids=solana&price_change_percentage=1h%2C24h&sparkline=true');
  const response = await fetch(url, { headers: coinGeckoHeaders(), next: { revalidate: 12 }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) {
    if (response.status === 429) throw new Error('CoinGecko rate limit reached');
    throw new Error('CoinGecko market snapshot HTTP ' + response.status);
  }
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  const price = Number(row?.current_price);
  if (!Number.isFinite(price) || price <= 0) throw new Error('CoinGecko returned invalid SOL price');
  failures = 0;
  retryAfter = 0;
  return {
    price,
    change24h: Number(row?.price_change_percentage_24h ?? 0),
    volume24h: Number(row?.total_volume ?? 0),
    marketCap: Number(row?.market_cap ?? 0),
    sparkline: Array.isArray(row?.sparkline_in_7d?.price) ? row.sparkline_in_7d.price.map(Number).filter((n:number)=>Number.isFinite(n)&&n>0).slice(-48) : [],
    sourceUpdatedAt: new Date().toISOString(),
  };
}
export async function getSolMarketSnapshot(): Promise<SolMarketSnapshot> {
  const now = Date.now();
  if (cached && now - lastFetch < FRESH_MS) return cached;
  if (cached && now < retryAfter) return cached;
  if (!pending) pending = fetchSnapshot().then(value => { cached = value; lastFetch = Date.now(); failures = 0; retryAfter = 0; return value; })
    .catch(error => {
      failures += 1;
      retryAfter = Date.now() + Math.min(MAX_BACKOFF_MS, 12000 * (2 ** Math.min(failures - 1, 5)));
      if (cached) return cached;
      throw error;
    }).finally(() => { pending = null; });
  return pending;
}

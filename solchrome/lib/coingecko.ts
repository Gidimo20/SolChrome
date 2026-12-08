export type CoinGeckoPlan = 'pro' | 'demo' | 'public';

export function getCoinGeckoConfig() {
  const proKey = process.env.COINGECKO_PRO_API_KEY?.trim();
  const demoKey = process.env.COINGECKO_DEMO_API_KEY?.trim();

  if (proKey) {
    return {
      plan: 'pro' as const,
      baseUrl: 'https://pro-api.coingecko.com/api/v3',
      headers: { accept: 'application/json', 'x-cg-pro-api-key': proKey },
    };
  }

  if (demoKey) {
    return {
      plan: 'demo' as const,
      baseUrl: 'https://api.coingecko.com/api/v3',
      headers: { accept: 'application/json', 'x-cg-demo-api-key': demoKey },
    };
  }

  return {
    plan: 'public' as const,
    baseUrl: 'https://api.coingecko.com/api/v3',
    headers: { accept: 'application/json' },
  };
}

export function coinGeckoUrl(path: string) {
  const config = getCoinGeckoConfig();
  return config.baseUrl + (path.startsWith('/') ? path : '/' + path);
}

export function coinGeckoHeaders() {
  const headers: Record<string, string> = { accept: 'application/json' };
  const proKey = process.env.COINGECKO_PRO_API_KEY?.trim();
  const demoKey = process.env.COINGECKO_DEMO_API_KEY?.trim();
  if (proKey) headers['x-cg-pro-api-key'] = proKey;
  else if (demoKey) headers['x-cg-demo-api-key'] = demoKey;
  return headers;
}

export async function getCoinGeckoSolPrice(): Promise<number> {
  const response = await fetch(coinGeckoUrl('/simple/price?ids=solana&vs_currencies=usd'), {
    headers: coinGeckoHeaders(),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('CoinGecko SOL price unavailable.');
  const data = await response.json();
  const price = Number(data?.solana?.usd);
  if (!Number.isFinite(price) || price <= 0) throw new Error('CoinGecko returned an invalid SOL price.');
  return price;
}

export async function getCoinGeckoTrending(forceRefresh = false) {
  const response = await fetch(coinGeckoUrl('/search/trending'), {
    headers: coinGeckoHeaders(),
    ...(forceRefresh ? { cache: 'no-store' as const } : { next: { revalidate: 60 } }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('CoinGecko trending feed unavailable.');
  const data = await response.json();
  return (data.coins || []).map((entry: any) => entry.item).filter(Boolean);
}

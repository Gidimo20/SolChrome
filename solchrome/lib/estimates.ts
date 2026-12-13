// The shape of /api/asset-markets as the browser uses it, and how the best result is chosen.
export type CexLeg = {
  buyExchange: string; sellExchange: string; buyPair: string; sellPair: string; tradeSizeUsd: number;
  grossProfitUsd: number; grossProfitPct: number; estimatedNetProfitUsd: number | null; feeBps: number | null;
};
export type DexLeg = {
  buyVenue: string; sellVenue: string; cexPair: string; tradeSizeUsd: number; grossProfitUsd: number; grossProfitPct: number;
  estimatedNetProfitUsd: number | null; cexFeeBps: number | null; jupiterPriceImpactPct: number | null;
};
export type DexSpread = { buyVenue: string; sellVenue: string; grossSpreadPct: number; buyPoolUrl: string; sellPoolUrl: string };
export type Venue = { exchange: string; exchangeId: string; pair: string; baseAsset: string; targetAsset: string; priceUsd: number; volume24hUsd: number; tradeUrl: string | null };
export type AssetMarkets = {
  markets?: Venue[]; executionEstimate?: CexLeg | null; dexCexEstimate?: DexLeg | null;
  dexDexSpreads?: DexSpread[]; warnings?: string[]; fetchedAt?: string; error?: string;
  binanceNetworkCheck?: boolean;
};
export type Estimate = { source: string; buy: string; sell: string; gross: number; net: number | null; pct: number; size: number };

export function estimates(data: AssetMarkets): Estimate[] {
  const list: Estimate[] = [];
  const cex = data.executionEstimate;
  if (cex) list.push({ source: 'Exchange to exchange', buy: cex.buyExchange, sell: cex.sellExchange, gross: cex.grossProfitUsd, net: cex.estimatedNetProfitUsd, pct: cex.grossProfitPct, size: cex.tradeSizeUsd });
  const dex = data.dexCexEstimate;
  if (dex) list.push({ source: 'Jupiter and exchange', buy: dex.buyVenue, sell: dex.sellVenue, gross: dex.grossProfitUsd, net: dex.estimatedNetProfitUsd, pct: dex.grossProfitPct, size: dex.tradeSizeUsd });
  return list;
}

export function bestEstimate(data: AssetMarkets): Estimate | null {
  return estimates(data).sort((a, b) => (b.net ?? b.gross) - (a.net ?? a.gross))[0] || null;
}

export async function fetchAssetMarkets(coinId: string, mint: string, tradeSizeUsd: number, signal?: AbortSignal, feeBps?: number): Promise<AssetMarkets> {
  const params = new URLSearchParams({ coinId, mint, tradeSizeUsd: String(tradeSizeUsd) });
  if (feeBps !== undefined) params.set('feeBps', String(feeBps));
  const response = await fetch('/api/asset-markets?' + params, { cache: 'no-store', signal });
  const data = await response.json() as AssetMarkets;
  if (!response.ok) throw new Error(data.error || 'Market data is unavailable.');
  return data;
}

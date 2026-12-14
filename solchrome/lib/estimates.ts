// The shape of /api/asset-markets as the browser uses it.
import type { DexEstimate, DexReference } from './arbitrage';

export type Estimate = DexEstimate;
export type DexSpread = { buyVenue: string; sellVenue: string; grossSpreadPct: number; buyPoolUrl: string; sellPoolUrl: string };
export type AssetMarkets = {
  estimate?: Estimate | null; dexMarkets?: DexReference[]; dexDexSpreads?: DexSpread[]; venuesQuoted?: string[];
  rateLimited?: boolean; warnings?: string[]; fetchedAt?: string; error?: string;
};

export async function fetchAssetMarkets(mint: string, tradeSizeUsd: number, networkCostUsd?: number): Promise<AssetMarkets> {
  const params = new URLSearchParams({ mint, tradeSizeUsd: String(tradeSizeUsd) });
  if (networkCostUsd !== undefined) params.set('networkCostUsd', String(networkCostUsd));
  const response = await fetch('/api/asset-markets?' + params, { cache: 'no-store' });
  const data = await response.json() as AssetMarkets;
  if (!response.ok) throw new Error(data.error || 'Market data is unavailable.');
  return data;
}

// The Reality check scoreboard: when CoinGecko pools showed a price gap, could a quoted route keep any of it?
// Only the server writes here, from quotes it has just taken, so a visitor cannot submit a result.
import { resolveNetworkCost, type DexDexSpread, type DexEstimate } from './arbitrage';
import { logError } from './logger';

// One trade size only, so that every check can be compared with every other.
export const CHECK_SIZE_USD = 1000;
// A token is counted at most once in this long, however often it is looked at.
const BUCKET_MS = 5 * 60_000;
export const WINDOW_HOURS = 24;

export type CheckRow = { mint: string; bucket: number; gap_pct: number; net_usd: number; buy_venue: string; sell_venue: string };
export type StoredCheck = Pick<CheckRow, 'gap_pct' | 'net_usd'> & { mint: string };
export type Scoreboard = {
  checks: number; tokens: number; profitable: number;
  medianGapUsd: number | null; medianNetUsd: number | null;
};

export function toCheckRow(
  input: { mint: string; spread?: DexDexSpread; estimate: DexEstimate | null; rateLimited: boolean }, now = Date.now(),
): CheckRow | null {
  const { mint, spread, estimate, rateLimited } = input;
  // A check cut short by a rate limit may have missed the better route, so it says nothing.
  if (!spread || !estimate || rateLimited || estimate.tradeSizeUsd !== CHECK_SIZE_USD || !(spread.grossSpreadPct > 0)) return null;
  return {
    mint, bucket: Math.floor(now / BUCKET_MS),
    gap_pct: spread.grossSpreadPct,
    // The site's own network cost, not the one the visitor typed in.
    net_usd: estimate.grossProfitUsd - resolveNetworkCost(null),
    buy_venue: estimate.buyVenue, sell_venue: estimate.sellVenue,
  };
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function summarize(rows: StoredCheck[]): Scoreboard {
  return {
    checks: rows.length,
    tokens: new Set(rows.map(row => row.mint)).size,
    profitable: rows.filter(row => row.net_usd > 0).length,
    medianGapUsd: median(rows.map(row => row.gap_pct / 100 * CHECK_SIZE_USD)),
    medianNetUsd: median(rows.map(row => row.net_usd)),
  };
}

export function scoreboardConfig() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && serviceKey ? { url, serviceKey } : null;
}

async function store(config: NonNullable<ReturnType<typeof scoreboardConfig>>, path: string, timeoutMs: number, init: RequestInit = {}) {
  const response = await fetch(config.url + '/rest/v1/' + path, {
    ...init, cache: 'no-store', signal: AbortSignal.timeout(timeoutMs),
    headers: { apikey: config.serviceKey, Authorization: 'Bearer ' + config.serviceKey, 'Content-Type': 'application/json', ...init.headers },
  });
  if (!response.ok) throw new Error('Scoreboard storage returned HTTP ' + response.status);
  return response;
}

/** Saves a check. It never fails or noticeably delays the estimate it came from. */
export async function recordCheck(row: CheckRow | null) {
  const config = scoreboardConfig();
  if (!config || !row) return;
  try {
    await store(config, 'gap_checks?on_conflict=mint,bucket', 1500, {
      method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    });
  } catch (error) {
    logError('reality-check', error);
  }
}

export async function readChecks(config: NonNullable<ReturnType<typeof scoreboardConfig>>): Promise<StoredCheck[]> {
  const since = new Date(Date.now() - WINDOW_HOURS * 3_600_000).toISOString();
  const query = 'gap_checks?select=mint,gap_pct,net_usd&order=created_at.desc&limit=1000&created_at=gte.' + encodeURIComponent(since);
  return (await store(config, query, 8000)).json() as Promise<StoredCheck[]>;
}

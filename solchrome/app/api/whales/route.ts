import { NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
import { logError } from '@/lib/logger';
import { rpc } from '@/lib/rpc';
import { groupWhaleTrades, walletTags, type PoolTrade, type Token } from '@/lib/whales';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Resource = { id?: string; attributes?: Record<string, any>; relationships?: Record<string, { data?: { id?: string } }> };

async function cg(path: string) {
  // Shared between visitors for half a minute, so traffic does not multiply provider calls.
  const response = await fetch(coinGeckoUrl(path), { headers: coinGeckoHeaders(), next: { revalidate: 30 }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`CoinGecko Onchain API returned HTTP ${response.status}.`);
  return response.json();
}

// A plan without wallet labels refuses every call, so stop asking for an hour after a refusal.
let labelsRefusedUntil = 0;

async function getIdentities(wallets: string[], apiKey: string) {
  const identities = new Map<string, { label: string; tags: string[] }>();
  if (!wallets.length || Date.now() < labelsRefusedUntil) return identities;
  try {
    const response = await fetch('https://api.helius.xyz/v1/wallet/batch-identity?api-key=' + encodeURIComponent(apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addresses: wallets }), cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    if (response.status === 401 || response.status === 403) labelsRefusedUntil = Date.now() + 3_600_000;
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const payload = await response.json();
    const rows = Array.isArray(payload) ? payload : payload.data || payload.identities || [];
    for (const row of rows) {
      const wallet = String(row.address || row.wallet || '');
      const tags = Array.isArray(row.tags) ? row.tags.map((tag: any) => typeof tag === 'string' ? tag : tag.name || tag.label).filter(Boolean) : [];
      const label = row.name || row.identity || row.label || tags[0];
      if (wallet && label) identities.set(wallet, { label: String(label), tags: tags.slice(0, 3) });
    }
  } catch (error) {
    logError('whale-identity', error);
  }
  return identities;
}

// One call covers up to 100 wallets and works on any RPC plan.
async function getSolBalances(wallets: string[]) {
  const balances = new Map<string, number>();
  if (!wallets.length) return balances;
  const batch = wallets.slice(0, 100);
  const result = await rpc<{ value?: Array<{ lamports?: number } | null> }>('getMultipleAccounts', [batch, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }]);
  result?.value?.forEach((account, index) => {
    if (typeof account?.lamports === 'number') balances.set(batch[index], account.lamports / 1e9);
  });
  return balances;
}

export async function GET() {
  const configured = Number(process.env.WHALE_MIN_USD || 100000);
  const minimumUsd = Number.isFinite(configured) ? Math.max(100000, configured) : 100000;
  try {
    const poolData = await cg('/onchain/pools/megafilter?networks=solana&reserve_in_usd_min=5000000&sort=h24_volume_usd_desc&page=1&include=base_token,quote_token,dex');
    const included = new Map<string, Resource>((poolData.included || []).map((item: Resource) => [item.id || '', item]));
    const pools: Resource[] = (poolData.data || []).filter((pool: Resource) => Number(pool.attributes?.reserve_in_usd || 0) >= 5_000_000).slice(0, 12);
    let failedTradeFeeds = 0;
    const trades: PoolTrade[] = (await Promise.all(pools.map(async pool => {
      const address = String(pool.attributes?.address || pool.id?.split('_').slice(1).join('_') || '');
      const tokenFor = (side: 'base' | 'quote'): Token => {
        const id = pool.relationships?.[side + '_token']?.data?.id || '';
        const attr = included.get(id)?.attributes || {};
        return {
          address: String(attr.address || id.split('_').slice(1).join('_')), name: String(attr.name || attr.symbol || 'Solana token'),
          symbol: String(attr.symbol || 'TOKEN'), priceUsd: Number(pool.attributes?.[side + '_token_price_usd'] || 0),
        };
      };
      const dexId = pool.relationships?.dex?.data?.id || '';
      const venue = String(included.get(dexId)?.attributes?.name || dexId || 'Solana DEX');
      try {
        const data = await cg('/onchain/networks/solana/pools/' + encodeURIComponent(address) + '/trades');
        return (data.data || []).flatMap((trade: Resource) => {
          const attr = trade.attributes || {};
          if (attr.kind !== 'buy' && attr.kind !== 'sell') return [];
          const raw = attr.block_timestamp || attr.block_created_at || null;
          return [{
            wallet: String(attr.tx_from_address || attr.from_address || ''),
            signature: String(attr.tx_hash || attr.transaction_hash || trade.id || ''),
            kind: attr.kind, usd: Number(attr.volume_in_usd || attr.volume_usd || 0), venue,
            timestamp: typeof raw === 'number' ? new Date(raw * 1000).toISOString() : raw ? String(raw) : null,
            base: tokenFor('base'), quote: tokenFor('quote'),
          }] as PoolTrade[];
        }) as PoolTrade[];
      } catch (error) {
        logError('whale-trades', error, { pool: address });
        failedTradeFeeds += 1;
        return [] as PoolTrade[];
      }
    }))).flat();

    const groups = groupWhaleTrades(trades, minimumUsd).slice(0, 50);
    const key = process.env.HELIUS_API_KEY;
    const wallets = [...new Set(groups.map(group => group.wallet))];
    const [identities, balances] = await Promise.all([
      key ? getIdentities(wallets, key) : new Map<string, { label: string; tags: string[] }>(),
      getSolBalances(wallets),
    ]);
    const alerts = groups.map(group => ({
      ...group,
      label: identities.get(group.wallet)?.label || group.wallet.slice(0, 5) + '…' + group.wallet.slice(-4),
      walletTags: [...(identities.get(group.wallet)?.tags || []), ...walletTags(group, groups, balances.get(group.wallet))],
    }));
    return NextResponse.json({
      alerts, thresholdUsd: minimumUsd, monitoredPools: pools.length, failedTradeFeeds, fetchedAt: new Date().toISOString(),
      message: failedTradeFeeds ? `${failedTradeFeeds} pool trade feed(s) could not be loaded, so results may be incomplete.` : '',
      coverage: 'Recent trades from up to 12 of the busiest Solana pools with at least $5M liquidity. Not a scan of the whole chain.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logError('whales', error);
    return NextResponse.json({ alerts: [], thresholdUsd: minimumUsd, error: error instanceof Error ? error.message : 'Whale trade feed unavailable.' }, { status: 502 });
  }
}

import { NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Resource = { id?: string; attributes?: Record<string, any>; relationships?: Record<string, { data?: { id?: string } }> };
type WhaleTrade = { id?: string; attributes?: Record<string, any> };
type WhaleAlert = {
  wallet: string; label: string; walletTags: string[]; walletType?: string;
  signature: string; type: string; direction: 'BUY'; tokenName: string; tokenSymbol: string;
  tokenAddress: string; estimatedUsd: number; solAmount: number; timestamp: string | null;
  description: string; venue: string;
};

async function cg(path: string) {
  const response = await fetch(coinGeckoUrl(path), { headers: coinGeckoHeaders(), cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`CoinGecko Onchain API returned HTTP ${response.status}.`);
  return response.json();
}

async function getIdentity(wallet: string, apiKey: string) {
  try {
    const response = await fetch(`https://api.helius.xyz/v1/wallet/${encodeURIComponent(wallet)}/identity?api-key=${encodeURIComponent(apiKey)}`, {
      cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { label: wallet.slice(0,5)+'…'+wallet.slice(-4), tags: [], type: 'Unlabelled wallet' };
    const data = await response.json();
    const tags = Array.isArray(data.tags) ? data.tags.map((tag: any) => typeof tag === 'string' ? tag : tag.name || tag.label).filter(Boolean) : [];
    return {
      label: data.name || data.identity || data.label || (tags[0] ? String(tags[0]) : wallet.slice(0,5)+'…'+wallet.slice(-4)),
      tags: tags.slice(0,8), type: data.type || data.accountType || 'Wallet',
    };
  } catch {
    return { label: wallet.slice(0,5)+'…'+wallet.slice(-4), tags: [], type: 'Unlabelled wallet' };
  }
}

export async function GET() {
  const minimumUsd = Math.max(100000, Number(process.env.WHALE_MIN_USD || 100000));
  const heliusKey = process.env.HELIUS_API_KEY;
  try {
    const poolData = await cg('/onchain/networks/solana/pools/megafilter?sort=h24_volume_usd_desc&page=1&include=base_token,quote_token,dex');
    const pools: Resource[] = Array.isArray(poolData.data) ? poolData.data : [];
    const included: Resource[] = Array.isArray(poolData.included) ? poolData.included : [];
    const includedById = new Map(included.map(item => [item.id || '', item]));
    const candidates = pools
      .filter(pool => Number(pool.attributes?.reserve_in_usd || 0) >= 5_000_000)
      .slice(0, 12);
    const tradePages = await Promise.all(candidates.map(async pool => {
      const address = String(pool.attributes?.address || pool.id?.split('_').slice(1).join('_') || '');
      if (!address) return { pool, address, trades: [] as WhaleTrade[] };
      try {
        const data = await cg('/onchain/networks/solana/pools/'+encodeURIComponent(address)+'/trades');
        return { pool, address, trades: (Array.isArray(data.data) ? data.data : []) as WhaleTrade[] };
      } catch { return { pool, address, trades: [] as WhaleTrade[] }; }
    }));

    const detected: Array<{ wallet: string; signature: string; tokenName: string; tokenSymbol: string; tokenAddress: string; usd: number; timestamp: string | null; venue: string; raw: any }> = [];
    for (const { pool, address, trades } of tradePages) {
      const baseId = pool.relationships?.base_token?.data?.id || '';
      const baseToken = includedById.get(baseId);
      const tokenAttr = baseToken?.attributes || {};
      const tokenAddress = String(tokenAttr.address || baseId.split('_').slice(1).join('_') || '');
      const tokenName = String(tokenAttr.name || tokenAttr.symbol || 'Solana token');
      const tokenSymbol = String(tokenAttr.symbol || 'TOKEN').toUpperCase();
      const venueId = pool.relationships?.dex?.data?.id || '';
      const venue = String(includedById.get(venueId)?.attributes?.name || venueId || 'Solana DEX');
      for (const trade of trades) {
        const attr = trade.attributes || {};
        const kind = String(attr.kind || '').toLowerCase();
        const usd = Number(attr.volume_in_usd || attr.volume_usd || 0);
        const wallet = String(attr.tx_from_address || attr.from_address || '');
        const signature = String(attr.tx_hash || attr.transaction_hash || trade.id || '');
        if (kind !== 'buy' || usd < minimumUsd || !wallet || !signature) continue;
        detected.push({
          wallet, signature, tokenName, tokenSymbol, tokenAddress, usd,
          timestamp: attr.block_timestamp || attr.block_created_at || null, venue, raw: attr,
        });
      }
    }

    const unique = [...new Map(detected.map(item => [item.signature, item])).values()]
      .sort((a,b) => b.usd-a.usd).slice(0,20);
    const identities = new Map<string, Awaited<ReturnType<typeof getIdentity>>>();
    if (heliusKey) {
      await Promise.all([...new Set(unique.map(item => item.wallet))].map(async wallet => {
        identities.set(wallet, await getIdentity(wallet, heliusKey));
      }));
    }
    const alerts: WhaleAlert[] = unique.map(item => {
      const identity = identities.get(item.wallet);
      return {
        wallet: item.wallet, label: identity?.label || item.wallet.slice(0,5)+'…'+item.wallet.slice(-4),
        walletTags: identity?.tags || [], walletType: identity?.type || 'Wallet',
        signature: item.signature, type: 'DEX_TRADE', direction: 'BUY',
        tokenName: item.tokenName, tokenSymbol: item.tokenSymbol, tokenAddress: item.tokenAddress,
        estimatedUsd: Number(item.usd.toFixed(2)), solAmount: 0, timestamp: item.timestamp,
        description: 'Buy trade indexed from a Solana liquidity pool.', venue: item.venue,
      };
    });
    const message = !heliusKey
      ? 'CoinGecko trade detection is active, but add HELIUS_API_KEY to enrich detected wallets with public identity labels. Unlabelled wallets remain visible.'
      : alerts.length ? 'Large Solana buy trades detected from high-liquidity pools. Helius identity labels are shown when available; labels do not establish a wallet owner’s real-world identity.'
      : 'No $100,000+ buy trades were found in the latest trades from the monitored pools.';
    return NextResponse.json({
      alerts, thresholdUsd: minimumUsd, message,
      source: 'CoinGecko Onchain pool trades + Helius wallet identity',
      monitoredPools: candidates.length, fetchedAt: new Date().toISOString(),
      coverage: 'This scans recent trades from the top 12 Solana pools with at least $5M liquidity returned by CoinGecko Megafilter. It is not a complete chain-wide historical scan of every Solana pool.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ alerts: [], thresholdUsd: minimumUsd, message: error instanceof Error ? error.message : 'Whale trade feed unavailable.', source: 'CoinGecko Onchain + Helius' }, { status: 502 });
  }
}

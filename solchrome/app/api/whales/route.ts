import { NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Resource = { id?: string; attributes?: Record<string, any>; relationships?: Record<string, { data?: { id?: string } }> };
type WhaleTrade = { id?: string; attributes?: Record<string, any> };
type WhaleAlert = { wallet: string; label: string; walletTags: string[]; walletType?: string; signature: string; type: string; direction: 'BUY'; tokenName: string; tokenSymbol: string; tokenAddress: string; estimatedUsd: number; solAmount: number; timestamp: string | null; description: string; venue: string };
async function cg(path: string) {
  const response = await fetch(coinGeckoUrl(path), { headers: coinGeckoHeaders(), cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`CoinGecko Onchain API returned HTTP ${response.status}.`);
  return response.json();
}
async function getIdentities(wallets: string[], apiKey: string) {
  const fallback = new Map(wallets.map(wallet => [wallet, { label: wallet.slice(0,5)+'…'+wallet.slice(-4), tags: [] as string[], type: 'Unlabelled wallet' }]));
  if (!wallets.length) return fallback;
  try {
    const response = await fetch('https://api.helius.xyz/v1/wallet/batch-identity?api-key='+encodeURIComponent(apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addresses: wallets }), cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return fallback;
    const payload = await response.json();
    const rows = Array.isArray(payload) ? payload : Array.isArray(payload.data) ? payload.data : Array.isArray(payload.identities) ? payload.identities : [];
    for (const row of rows) {
      const wallet = String(row.address || row.wallet || '');
      if (!wallet || !fallback.has(wallet)) continue;
      const tags = Array.isArray(row.tags) ? row.tags.map((tag: any) => typeof tag === 'string' ? tag : tag.name || tag.label).filter(Boolean) : [];
      fallback.set(wallet, { label: row.name || row.identity || row.label || (tags[0] ? String(tags[0]) : wallet.slice(0,5)+'…'+wallet.slice(-4)), tags: tags.slice(0,8), type: row.type || row.category || 'Wallet' });
    }
  } catch { /* keep address-only labels when Helius identity lookup is unavailable */ }
  return fallback;
}
export async function GET() {
  const configured = Number(process.env.WHALE_MIN_USD || 100000);
  const minimumUsd = Number.isFinite(configured) ? Math.max(100000, configured) : 100000;
  const heliusKey = process.env.HELIUS_API_KEY;
  try {
    const poolData = await cg('/onchain/pools/megafilter?networks=solana&reserve_in_usd_min=5000000&sort=h24_volume_usd_desc&page=1&include=base_token,quote_token,dex');
    const pools: Resource[] = Array.isArray(poolData.data) ? poolData.data : [];
    const included: Resource[] = Array.isArray(poolData.included) ? poolData.included : [];
    const includedById = new Map(included.map(item => [item.id || '', item]));
    const candidates = pools.filter(pool => Number(pool.attributes?.reserve_in_usd || 0) >= 5_000_000).slice(0,12);
    const tradePages = await Promise.all(candidates.map(async pool => {
      const address = String(pool.attributes?.address || pool.id?.split('_').slice(1).join('_') || '');
      if (!address) return { pool, trades: [] as WhaleTrade[] };
      try { const data = await cg('/onchain/networks/solana/pools/'+encodeURIComponent(address)+'/trades'); return { pool, trades: (Array.isArray(data.data) ? data.data : []) as WhaleTrade[] }; }
      catch (error) { return { pool, trades: [] as WhaleTrade[], error: error instanceof Error ? error.message : 'Pool trades unavailable.' }; }
    }));
    const failedTradeFeeds = tradePages.filter(result => result.error).length;
    const detected: Array<{ wallet: string; signature: string; tokenName: string; tokenSymbol: string; tokenAddress: string; usd: number; timestamp: string | null; venue: string }> = [];
    for (const { pool, trades } of tradePages) {
      const baseId = pool.relationships?.base_token?.data?.id || '';
      const quoteId = pool.relationships?.quote_token?.data?.id || '';
      const dexId = pool.relationships?.dex?.data?.id || '';
      const venue = String(includedById.get(dexId)?.attributes?.name || dexId || 'Solana DEX');
      const tokenFor = (id: string) => {
        const attr = includedById.get(id)?.attributes || {};
        return { address: String(attr.address || id.split('_').slice(1).join('_') || ''), name: String(attr.name || attr.symbol || 'Solana token'), symbol: String(attr.symbol || 'TOKEN').toUpperCase() };
      };
      for (const trade of trades) {
        const attr = trade.attributes || {}, kind = String(attr.kind || '').toLowerCase(), usd = Number(attr.volume_in_usd || attr.volume_usd || 0);
        const wallet = String(attr.tx_from_address || attr.from_address || ''), signature = String(attr.tx_hash || attr.transaction_hash || trade.id || '');
        if ((kind !== 'buy' && kind !== 'sell') || usd < minimumUsd || !wallet || !signature) continue;
        // GeckoTerminal classifies the trade relative to the pool's base token:
        // buy = wallet acquired base; sell = wallet acquired quote.
        const acquired = tokenFor(kind === 'buy' ? baseId : quoteId);
        if (!acquired.address) continue;
        const rawTimestamp = attr.block_timestamp || attr.block_created_at || null;
        const timestamp = typeof rawTimestamp === 'number'
          ? new Date(rawTimestamp * 1000).toISOString()
          : rawTimestamp ? String(rawTimestamp) : null;
        detected.push({ wallet, signature, tokenName: acquired.name, tokenSymbol: acquired.symbol, tokenAddress: acquired.address, usd, timestamp, venue });
      }
    }
    const unique = [...new Map(detected.map(item => [item.signature + ':' + item.tokenAddress, item])).values()].sort((a,b) => b.usd-a.usd).slice(0,20);
    const identities = heliusKey ? await getIdentities([...new Set(unique.map(item => item.wallet))], heliusKey) : new Map();
    const alerts: WhaleAlert[] = unique.map(item => {
      const identity = identities.get(item.wallet);
      return { wallet: item.wallet, label: identity?.label || item.wallet.slice(0,5)+'…'+item.wallet.slice(-4), walletTags: identity?.tags || [], walletType: identity?.type || 'Wallet',
        signature: item.signature, type: 'DEX_TRADE', direction: 'BUY', tokenName: item.tokenName, tokenSymbol: item.tokenSymbol, tokenAddress: item.tokenAddress,
        estimatedUsd: Number(item.usd.toFixed(2)), solAmount: 0, timestamp: item.timestamp, description: 'Buy trade indexed from a Solana liquidity pool.', venue: item.venue };
    });
    const message = alerts.length
      ? heliusKey ? 'Large Solana buy trades detected. Helius labels are shown when available and do not establish a wallet owner’s real-world identity.'
        : 'Trade detection is active. Add HELIUS_API_KEY to enrich detected wallets with public identity labels; unlabeled wallets remain visible.'
      : failedTradeFeeds ? 'No qualifying buys were returned by the available feeds; this scan is incomplete.'
        : 'No $100,000+ buys were found in the latest trades from the monitored high-liquidity pools.';
    const statusMessage = failedTradeFeeds ? `${message} ${failedTradeFeeds} monitored pool trade feed(s) could not be loaded; results may be incomplete.` : message;
    return NextResponse.json({ alerts, thresholdUsd: minimumUsd, message: statusMessage, source: 'CoinGecko Onchain pool trades + Helius wallet identity', monitoredPools: candidates.length, failedTradeFeeds, fetchedAt: new Date().toISOString(),
      coverage: 'Scans recent trades from the top 12 Solana pools with at least $5M liquidity returned by CoinGecko Megafilter. It is not a complete chain-wide scan of every Solana pool.' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ alerts: [], thresholdUsd: minimumUsd, message: error instanceof Error ? error.message : 'Whale trade feed unavailable.', source: 'CoinGecko Onchain + Helius' }, { status: 502 });
  }
}

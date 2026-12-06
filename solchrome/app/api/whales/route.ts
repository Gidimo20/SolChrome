import { NextResponse } from 'next/server';
import { getSolPrice, getBirdeyeTokenPrice } from '@/lib/birdeye';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type NativeTransfer = { fromUserAccount?: string; toUserAccount?: string; amount?: number };
type TokenTransfer = { fromUserAccount?: string; toUserAccount?: string; mint?: string; tokenAmount?: number };
type EnhancedTransaction = {
  signature?: string; type?: string; timestamp?: number; description?: string;
  nativeTransfers?: NativeTransfer[]; tokenTransfers?: TokenTransfer[];
};

export async function GET() {
  const key = process.env.HELIUS_API_KEY;
  const wallets = [...new Set((process.env.HELIUS_WHALE_WALLETS || '').split(',').map(x => x.trim()).filter(Boolean))].slice(0, 10);
  if (!key) return NextResponse.json({ alerts: [], message: 'Add HELIUS_API_KEY and HELIUS_WHALE_WALLETS to .env.local to enable wallet monitoring.' });
  if (!wallets.length) return NextResponse.json({ alerts: [], message: 'Add comma-separated wallet addresses to HELIUS_WHALE_WALLETS.' });

  let solUsd = 0;
  try { solUsd = (await getSolPrice()).price; } catch { /* report SOL quantities without a USD estimate */ }
  const configuredThreshold = Number(process.env.WHALE_MIN_USD || 10000);
  const minimumUsd = Number.isFinite(configuredThreshold) ? Math.max(0, configuredThreshold) : 10000;

  const results = await Promise.all(wallets.map(async (wallet) => {
    try {
      const url = new URL('https://api-mainnet.helius-rpc.com/v0/addresses/' + encodeURIComponent(wallet) + '/transactions');
      url.searchParams.set('api-key', key);
      url.searchParams.set('limit', '20');
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (!response.ok) return [];
      const data: EnhancedTransaction[] = await response.json();
      if (!Array.isArray(data)) return [];
      return data.map(tx => ({ wallet, tx }));
    } catch { return []; }
  }));

  const rows = results.flat();
  const tokenMints = [...new Set(rows.flatMap(({ wallet, tx }) => (tx.tokenTransfers || [])
    .filter(t => t.fromUserAccount === wallet || t.toUserAccount === wallet)
    .map(t => t.mint).filter((mint): mint is string => Boolean(mint))))].slice(0, 30);
  const tokenPrices = new Map<string, number>();
  if (process.env.BIRDEYE_API_KEY && tokenMints.length) {
    const prices = await Promise.all(tokenMints.map(async mint => [mint, await getBirdeyeTokenPrice(mint)] as const));
    for (const [mint, price] of prices) if (price) tokenPrices.set(mint, price);
  }

  const alerts = rows.map(({ wallet, tx }) => {
    const native = tx.nativeTransfers || [];
    const incomingLamports = native.filter(t => t.toUserAccount === wallet).reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const outgoingLamports = native.filter(t => t.fromUserAccount === wallet).reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const incomingSol = incomingLamports / 1e9;
    const outgoingSol = outgoingLamports / 1e9;
    const grossSol = incomingSol + outgoingSol;
    const tokenTransfers = (tx.tokenTransfers || []).filter(t => t.fromUserAccount === wallet || t.toUserAccount === wallet);
    const incomingTokenTransfers = tokenTransfers.filter(t => t.toUserAccount === wallet);
    const outgoingTokenTransfers = tokenTransfers.filter(t => t.fromUserAccount === wallet);
    const tokenTransferUsd = tokenTransfers.reduce((sum, transfer) => sum + Number(transfer.tokenAmount || 0) * (transfer.mint ? (tokenPrices.get(transfer.mint) || 0) : 0), 0);
    const solTransferUsd = grossSol * solUsd;
    const estimatedUsd = Math.max(solTransferUsd, tokenTransferUsd);
    let direction = incomingSol > outgoingSol ? 'SOL received' : outgoingSol > incomingSol ? 'SOL sent' : 'Token transfer';
    if (String(tx.type).toUpperCase() === 'SWAP') {
      if (incomingTokenTransfers.length && outgoingSol > 0) direction = 'Possible token buy';
      else if (outgoingTokenTransfers.length && incomingSol > 0) direction = 'Possible token sell';
      else direction = 'Swap activity';
    } else if (incomingTokenTransfers.length && !outgoingTokenTransfers.length) direction = 'Token received';
    else if (outgoingTokenTransfers.length && !incomingTokenTransfers.length) direction = 'Token sent';

    return {
      wallet, label: wallet.slice(0, 5) + '…' + wallet.slice(-4),
      signature: tx.signature || '', type: tx.type || 'TRANSACTION', direction,
      solAmount: Number(grossSol.toFixed(4)),
      estimatedUsd: estimatedUsd > 0 ? Number(estimatedUsd.toFixed(2)) : null,
      tokenTransfers: tokenTransfers.length,
      tokenMints: [...new Set(tokenTransfers.map(t => t.mint).filter(Boolean))].slice(0, 5),
      timestamp: tx.timestamp || null, description: tx.description || '',
      qualifiesAsLargeTransfer: estimatedUsd >= minimumUsd && estimatedUsd > 0,
    };
  }).filter(alert => alert.qualifiesAsLargeTransfer)
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 20);

  const message = alerts.length
    ? 'Large SOL or token transfer activity from configured wallets. “Possible buy/sell” is inferred from parsed swap transfers and is not proof of a trade motive.'
    : 'No transfers above the configured threshold were found in the latest transactions. Token USD valuation requires BIRDEYE_API_KEY; SOL transfers can use the CoinGecko fallback.';
  return NextResponse.json({ alerts, thresholdUsd: minimumUsd, message }, { headers: { 'Cache-Control': 'no-store' } });
}

import { NextResponse } from 'next/server';
import { getSolPrice } from '@/lib/birdeye';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type NativeTransfer = { fromUserAccount?: string; toUserAccount?: string; amount?: number };
type TokenTransfer = { fromUserAccount?: string; toUserAccount?: string; mint?: string; tokenAmount?: number };
type EnhancedTransaction = {
  signature?: string;
  type?: string;
  timestamp?: number;
  description?: string;
  nativeTransfers?: NativeTransfer[];
  tokenTransfers?: TokenTransfer[];
};

export async function GET() {
  const key = process.env.HELIUS_API_KEY;
  const wallets = [...new Set((process.env.HELIUS_WHALE_WALLETS || '').split(',').map(x => x.trim()).filter(Boolean))].slice(0, 10);
  if (!key) return NextResponse.json({ alerts: [], message: 'Add HELIUS_API_KEY and HELIUS_WHALE_WALLETS to .env.local to enable wallet monitoring.' });
  if (!wallets.length) return NextResponse.json({ alerts: [], message: 'Add comma-separated wallet addresses to HELIUS_WHALE_WALLETS.' });

  let solUsd = 0;
  try { solUsd = (await getSolPrice()).price; } catch { /* show SOL quantities without USD estimates */ }
  const configuredThreshold = Number(process.env.WHALE_MIN_USD || 10000);
  const minimumUsd = Number.isFinite(configuredThreshold) ? Math.max(0, configuredThreshold) : 10000;

  const results = await Promise.all(wallets.map(async (wallet) => {
    try {
      const url = new URL(`https://api-mainnet.helius-rpc.com/v0/addresses/${encodeURIComponent(wallet)}/transactions`);
      url.searchParams.set('api-key', key);
      url.searchParams.set('limit', '20');
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (!response.ok) return [];
      const data: EnhancedTransaction[] = await response.json();
      if (!Array.isArray(data)) return [];

      return data.map((tx) => {
        const native = tx.nativeTransfers || [];
        const incomingLamports = native.filter(t => t.toUserAccount === wallet).reduce((sum, t) => sum + Number(t.amount || 0), 0);
        const outgoingLamports = native.filter(t => t.fromUserAccount === wallet).reduce((sum, t) => sum + Number(t.amount || 0), 0);
        const netSol = (incomingLamports - outgoingLamports) / 1e9;
        const grossSol = (incomingLamports + outgoingLamports) / 1e9;
        const tokenTransfers = (tx.tokenTransfers || []).filter(t => t.fromUserAccount === wallet || t.toUserAccount === wallet);
        const estimatedUsd = grossSol * solUsd;
        const direction = netSol > 0 ? 'SOL received' : netSol < 0 ? 'SOL sent' : 'Token / account activity';
        return {
          wallet: wallet,
          label: `${wallet.slice(0, 5)}…${wallet.slice(-4)}`,
          signature: tx.signature || '',
          type: tx.type || 'TRANSACTION',
          direction,
          solAmount: Number(grossSol.toFixed(4)),
          estimatedUsd: solUsd ? Number(estimatedUsd.toFixed(2)) : null,
          tokenTransfers: tokenTransfers.length,
          timestamp: tx.timestamp || null,
          description: tx.description || '',
          qualifiesAsLargeTransfer: solUsd > 0 && estimatedUsd >= minimumUsd,
        };
      }).filter(tx => tx.qualifiesAsLargeTransfer);
    } catch { return []; }
  }));

  const alerts = results.flat().sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 20);
  return NextResponse.json({
    alerts,
    thresholdUsd: minimumUsd,
    message: alerts.length
      ? 'Large SOL transfer activity from configured wallets. Transfer direction is not proof of a token buy or sell.'
      : `No SOL transfers above $${minimumUsd.toLocaleString()} found in the latest transactions for the configured wallets.`,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

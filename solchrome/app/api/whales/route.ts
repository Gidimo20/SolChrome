import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const key = process.env.HELIUS_API_KEY;
  const wallets = (process.env.HELIUS_WHALE_WALLETS || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 10);
  if (!key) return NextResponse.json({ alerts: [], message: 'Add HELIUS_API_KEY and HELIUS_WHALE_WALLETS to .env.local to monitor wallets.' });
  if (!wallets.length) return NextResponse.json({ alerts: [], message: 'Add comma-separated wallet addresses to HELIUS_WHALE_WALLETS.' });
  const results = await Promise.all(wallets.map(async (wallet) => {
    try {
      const response = await fetch(`https://api.helius.xyz/v0/addresses/${encodeURIComponent(wallet)}/transactions?api-key=${encodeURIComponent(key)}&limit=5`, { cache: 'no-store' });
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data) ? data.map((tx: any) => ({
        label: `${wallet.slice(0, 5)}…${wallet.slice(-4)}`,
        signature: tx.signature,
        type: tx.type || 'TRANSACTION',
        amount: tx.nativeTransfers?.length ? `${(tx.nativeTransfers.reduce((sum: number, t: any) => sum + Number(t.amount || 0), 0) / 1e9).toFixed(3)} SOL transferred` : 'Token / account activity',
        timestamp: tx.timestamp,
      })) : [];
    } catch { return []; }
  }));
  const alerts = results.flat().sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 12);
  return NextResponse.json({ alerts, message: alerts.length ? 'Recent transactions from configured wallets. Transfers are not automatically classified as buys or sells.' : 'No recent transactions found for configured wallets.' }, { headers: { 'Cache-Control': 'no-store' } });
}

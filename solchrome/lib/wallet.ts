// Turns a Helius parsed transaction into what changed for one wallet. Pure, so it can be tested.
export type HeliusTransaction = {
  signature?: string; type?: string; source?: string; timestamp?: number; transactionError?: unknown;
  nativeTransfers?: Array<{ fromUserAccount?: string; toUserAccount?: string; amount?: number }>;
  tokenTransfers?: Array<{ fromUserAccount?: string; toUserAccount?: string; mint?: string; tokenAmount?: number }>;
};
export type Change = { mint: string; amount: number };
export type Activity = { signature: string; type: string; source: string; timestamp: string | null; failed: boolean; changes: Change[] };

export const NATIVE_SOL = 'So11111111111111111111111111111111111111112';

export function summarizeTransaction(tx: HeliusTransaction, wallet: string): Activity {
  const totals = new Map<string, number>();
  const add = (mint: string, from: string | undefined, to: string | undefined, amount: number) => {
    if (!mint || !Number.isFinite(amount) || from === to) return;
    if (to === wallet) totals.set(mint, (totals.get(mint) || 0) + amount);
    if (from === wallet) totals.set(mint, (totals.get(mint) || 0) - amount);
  };
  for (const move of tx.nativeTransfers || []) add(NATIVE_SOL, move.fromUserAccount, move.toUserAccount, (move.amount || 0) / 1e9);
  for (const move of tx.tokenTransfers || []) add(move.mint || '', move.fromUserAccount, move.toUserAccount, move.tokenAmount || 0);
  return {
    signature: tx.signature || '', type: (tx.type || 'UNKNOWN').replaceAll('_', ' ').toLowerCase(),
    source: tx.source && tx.source !== 'UNKNOWN' ? tx.source.replaceAll('_', ' ').toLowerCase() : '',
    timestamp: tx.timestamp ? new Date(tx.timestamp * 1000).toISOString() : null,
    failed: Boolean(tx.transactionError),
    // Tiny SOL movements are account rent and fees, not something the owner traded.
    changes: [...totals].filter(([mint, amount]) => mint === NATIVE_SOL ? Math.abs(amount) >= 0.003 : amount !== 0)
      .map(([mint, amount]) => ({ mint, amount })),
  };
}

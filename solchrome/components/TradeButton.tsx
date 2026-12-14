'use client';
import { useState } from 'react';
import { useWallet } from './Wallet';
import type { Estimate } from '@/lib/estimates';
import { money } from '@/lib/format';

type Trade = { transaction: string; minimumReceivedUsd: number; error?: string };

export default function TradeButton({ mint, estimate }: { mint: string; estimate: Estimate }) {
  const { connected, send } = useWallet();
  const [minProfit, setMinProfit] = useState('0.10');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ signature: string; status: string; minimum: number } | null>(null);
  const profitable = estimate.estimatedNetProfitUsd > 0;

  async function follow(signature: string, minimum: number) {
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise(done => setTimeout(done, 3000));
      try {
        const data = await (await fetch('/api/trade?signature=' + signature, { cache: 'no-store' })).json();
        if (data.status === 'confirmed' || data.status === 'failed') return setSent({ signature, minimum, status: data.status });
      } catch {}
    }
    setSent({ signature, minimum, status: 'unknown' });
  }

  async function trade() {
    if (!connected) return;
    setError(''); setSent(null); setBusy('Testing the trade…');
    try {
      const response = await fetch('/api/trade', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wallet: connected.address, mint, buyVenue: estimate.buyVenue, sellVenue: estimate.sellVenue,
          tradeSizeUsd: estimate.tradeSizeUsd, networkCostUsd: estimate.networkCostUsd, minProfitUsd: Math.max(0, Number(minProfit) || 0),
        }),
      });
      const data = await response.json() as Trade;
      if (!response.ok) throw new Error(data.error || 'The trade could not be prepared.');
      const { VersionedTransaction } = await import('@solana/web3.js');
      const transaction = VersionedTransaction.deserialize(Uint8Array.from(atob(data.transaction), character => character.charCodeAt(0)));
      // Never hand a wallet a transaction that is paid for by, or signed with, anyone else.
      const { header, staticAccountKeys } = transaction.message;
      if (header.numRequiredSignatures !== 1 || staticAccountKeys[0].toBase58() !== connected.address) throw new Error('The prepared trade does not match your wallet, so it was discarded.');
      setBusy('Approve it in ' + connected.wallet + '…');
      const signature = await send(transaction);
      setSent({ signature, status: 'pending', minimum: data.minimumReceivedUsd });
      void follow(signature, data.minimumReceivedUsd);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The trade could not be made.'); }
    setBusy('');
  }

  const words: Record<string, string> = {
    pending: 'Sent. Waiting for Solana to confirm…', confirmed: 'Confirmed. Both swaps went through.',
    failed: 'Failed on Solana. Neither swap happened; only the network fee was paid.', unknown: 'Not confirmed yet. Check the transaction before trying again.',
  };
  return <div className="stack" style={{ margin: '12px 0' }}>
    <div className="row">
      <label className="row">Minimum profit (USDC)<input style={{ width: 90 }} type="number" min={0} step="any" value={minProfit} onChange={event => setMinProfit(event.target.value)} /></label>
      <button type="button" className="btn primary" disabled={!connected || !profitable || Boolean(busy) || sent?.status === 'pending'} onClick={trade}>{busy || 'Make this trade'}</button>
    </div>
    <p className="small muted">{!profitable ? 'This route would lose money right now, so there is nothing to trade.'
      : !connected ? 'Connect a wallet to trade here.'
        : 'Both swaps go in one transaction that you approve in your wallet. If the sale would not cover ' + money(estimate.tradeSizeUsd) + ', network fees and your minimum profit, neither swap happens. A failed attempt still costs a small network fee.'}</p>
    {error && <p className="error" role="alert">{error}</p>}
    {sent && <p className="small" role="status">{words[sent.status]} Minimum you receive: {money(sent.minimum)} USDC. <a href={'https://solscan.io/tx/' + sent.signature} target="_blank" rel="noreferrer">View transaction ↗</a></p>}
  </div>;
}

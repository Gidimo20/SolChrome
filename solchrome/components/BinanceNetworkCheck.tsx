'use client';

import { useState } from 'react';

type NetworkStatus = {
  network: string;
  contractAddress: string | null;
  addressMatches: boolean | null;
  depositEnabled: boolean;
  withdrawEnabled: boolean;
  transferReady: boolean;
  withdrawFee: string | null;
  minimumWithdrawal: string | null;
};
type NetworkResponse = {
  configured?: boolean;
  coin?: string;
  foundOnBinance?: boolean;
  networkChecks?: NetworkStatus[];
  transferReady?: boolean;
  message?: string;
  error?: string;
};

export default function BinanceNetworkCheck({ coin, mint }: { coin: string; mint: string }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<NetworkResponse | null>(null);
  const [error, setError] = useState('');

  async function check() {
    setLoading(true); setResult(null); setError('');
    try {
      const params = new URLSearchParams({ coin, mint });
      const response = await fetch('/api/binance-network?' + params.toString(), { cache: 'no-store' });
      const data: NetworkResponse = await response.json();
      if (!response.ok) throw new Error(data.error || 'Binance network check failed.');
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not verify Binance network support.');
    } finally { setLoading(false); }
  }

  return <div className="binance-network-check">
    <button type="button" className="network-check-btn" onClick={check} disabled={loading}>
      {loading ? 'Checking…' : 'Verify Solana network'}
    </button>
    {error && <small className="network-check-error">{error}</small>}
    {result && <div className="network-check-result">
      <strong>{result.configured === false ? 'API setup required' : result.transferReady ? 'Solana transfer verified' : 'Not transfer-ready'}</strong>
      <small>{result.message || 'No network status returned.'}</small>
      {result.networkChecks?.map((network, index) => <small key={network.network + index}>
        {network.network}: deposits {network.depositEnabled ? 'enabled' : 'disabled'} · withdrawals {network.withdrawEnabled ? 'enabled' : 'disabled'} · mint {network.addressMatches === true ? 'matches' : network.addressMatches === false ? 'does not match' : 'not verified'}
      </small>)}
    </div>}
  </div>;
}

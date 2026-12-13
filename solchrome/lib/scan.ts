// Token safety report: RugCheck first, then plain on-chain facts if RugCheck cannot answer.
import { logError } from './logger';

export type ScanReport = {
  mint: string; source: 'RugCheck' | 'On-chain only';
  token?: { mintAuthority?: string | null; freezeAuthority?: string | null; supply?: number; decimals?: number };
  risks?: Array<{ name?: string; level?: string; description?: string; value?: string }>;
  topHolders?: Array<{ address?: string; pct?: number }>;
  score?: number; score_normalised?: number; totalMarketLiquidity?: number;
};

async function fromRugCheck(mint: string): Promise<ScanReport | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`https://api.rugcheck.xyz/v1/tokens/${mint}/report`, {
        headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(8000),
      });
      if (response.ok) return { ...(await response.json()), mint, source: 'RugCheck' };
      logError('scan-rugcheck', 'HTTP ' + response.status, { mint, attempt });
      // It has answered that it has no report, so asking again only keeps the visitor waiting.
      if (response.status < 500 && response.status !== 429) return null;
    } catch (error) {
      logError('scan-rugcheck', error, { mint, attempt });
    }
  }
  return null;
}

// Helius first when configured, then the public endpoint, so a bad key cannot break the fallback.
async function rpc<T>(method: string, params: unknown[]): Promise<T | null> {
  const key = process.env.HELIUS_API_KEY?.trim();
  const urls = [key && 'https://mainnet.helius-rpc.com/?api-key=' + encodeURIComponent(key), 'https://api.mainnet-beta.solana.com'];
  for (const url of urls) {
    if (!url) continue;
    try {
      const response = await fetch(url, {
        method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store',
        signal: AbortSignal.timeout(8000), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const payload = await response.json();
      if (payload.error) throw new Error(payload.error.message || 'RPC error');
      return payload.result as T;
    } catch (error) {
      logError('scan-rpc', error, { method, provider: url.includes('helius') ? 'helius' : 'public' });
    }
  }
  return null;
}

async function fromChain(mint: string): Promise<ScanReport | null> {
  type Account = { value?: { data?: { parsed?: { type?: string; info?: { mintAuthority?: string | null; freezeAuthority?: string | null; supply?: string; decimals?: number } } } } };
  const account = await rpc<Account>('getAccountInfo', [mint, { encoding: 'jsonParsed' }]);
  const parsed = account?.value?.data?.parsed;
  if (parsed?.type !== 'mint' || !parsed.info) return null;
  const { mintAuthority = null, freezeAuthority = null, supply, decimals = 0 } = parsed.info;
  const total = Number(supply) / 10 ** decimals;
  const largest = await rpc<{ value?: Array<{ address: string; uiAmount: number | null }> }>('getTokenLargestAccounts', [mint]);
  const topHolders = total > 0
    ? (largest?.value || []).map(holder => ({ address: holder.address, pct: (holder.uiAmount || 0) / total * 100 }))
    : [];
  const risks = [
    mintAuthority ? { name: 'Mint authority is active', level: 'warn', description: 'More tokens can be created.' } : null,
    freezeAuthority ? { name: 'Freeze authority is active', level: 'warn', description: 'Token accounts can be frozen.' } : null,
  ].filter(risk => risk !== null);
  return { mint, source: 'On-chain only', token: { mintAuthority, freezeAuthority, supply: total, decimals }, risks, topHolders };
}

export async function scanToken(mint: string): Promise<ScanReport | null> {
  return (await fromRugCheck(mint)) || fromChain(mint);
}

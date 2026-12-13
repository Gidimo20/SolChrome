import { logError } from './logger';

// Helius first when configured, then the public endpoint, so a bad key cannot break the fallback.
export async function rpc<T>(method: string, params: unknown[]): Promise<T | null> {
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
      logError('rpc', error, { method, provider: url.includes('helius') ? 'helius' : 'public' });
    }
  }
  return null;
}

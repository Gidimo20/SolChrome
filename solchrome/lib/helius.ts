export type HeliusEnhancedTransaction = {
  signature?: string; type?: string; timestamp?: number; description?: string;
  nativeTransfers?: Array<{ fromUserAccount?: string; toUserAccount?: string; amount?: number }>;
  tokenTransfers?: Array<{ fromUserAccount?: string; toUserAccount?: string; mint?: string; tokenAmount?: number }>;
};

export async function getWalletTransactions(address: string, apiKey = process.env.HELIUS_API_KEY, limit = 20): Promise<HeliusEnhancedTransaction[]> {
  if (!apiKey) throw new Error('HELIUS_API_KEY is not configured.');
  const url = new URL('https://api-mainnet.helius-rpc.com/v0/addresses/' + encodeURIComponent(address) + '/transactions');
  url.searchParams.set('api-key', apiKey); url.searchParams.set('limit', String(Math.min(100, Math.max(1, limit))));
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('Helius transaction history request failed.');
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error('Helius returned an unexpected transaction payload.');
  return data as HeliusEnhancedTransaction[];
}

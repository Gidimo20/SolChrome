export async function getJupiterOrder(input: { inputMint: string; outputMint: string; amount: string; taker?: string }) {
  const url = new URL('https://api.jup.ag/swap/v2/order');
  url.searchParams.set('inputMint', input.inputMint); url.searchParams.set('outputMint', input.outputMint); url.searchParams.set('amount', input.amount);
  if (input.taker) url.searchParams.set('taker', input.taker);
  const headers: Record<string,string> = { accept: 'application/json' };
  if (process.env.JUPITER_API_KEY) headers['x-api-key'] = process.env.JUPITER_API_KEY;
  const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  const data = await response.json();
  if (!response.ok || data?.errorMessage || !data?.outAmount) throw new Error(data?.errorMessage || data?.message || 'Jupiter order unavailable.');
  return data;
}

export async function executeJupiterOrder(signedTransaction: string, requestId: string) {
  const apiKey = process.env.JUPITER_API_KEY;
  if (!apiKey) throw new Error('JUPITER_API_KEY is required to execute swaps.');
  const response = await fetch('https://api.jup.ag/swap/v2/execute', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
    body: JSON.stringify({ signedTransaction, requestId }), cache: 'no-store', signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error || data?.message || 'Jupiter execution failed.');
  return data;
}

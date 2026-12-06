import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const key = process.env.JUPITER_API_KEY;
  if (!key) return NextResponse.json({ error: 'JUPITER_API_KEY is required to execute swaps. Add it to your server environment.' }, { status: 503 });

  let body: { signedTransaction?: string; requestId?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 }); }
  const signedTransaction = body.signedTransaction || '';
  const requestId = body.requestId || '';
  if (signedTransaction.length < 100 || signedTransaction.length > 20000 || !/^[a-zA-Z0-9-]{12,80}$/.test(requestId)) {
    return NextResponse.json({ error: 'A valid signed transaction and Jupiter request ID are required.' }, { status: 400 });
  }

  try {
    const response = await fetch('https://api.jup.ag/swap/v2/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, accept: 'application/json' },
      body: JSON.stringify({ signedTransaction, requestId }),
      cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data?.error || data?.message || 'Jupiter execution failed.', status: data?.status }, { status: response.status });
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error && error.name === 'TimeoutError' ? 'Jupiter execution timed out. Check the transaction status before retrying.' : 'Could not reach Jupiter execution service.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

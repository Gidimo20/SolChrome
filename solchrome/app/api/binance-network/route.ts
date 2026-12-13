import { NextRequest, NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import { createHmac } from 'node:crypto';
import { isSolanaAddress } from '@/lib/solana';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type BinanceNetwork = {
  network?: string;
  name?: string;
  contractAddress?: string;
  depositEnable?: boolean;
  withdrawEnable?: boolean;
  withdrawFee?: string;
  withdrawMin?: string;
};
type BinanceCoin = { coin?: string; name?: string; networkList?: BinanceNetwork[] };

export async function GET(request: NextRequest) {
  const coin = (request.nextUrl.searchParams.get('coin') || '').trim().toUpperCase();
  const mint = (request.nextUrl.searchParams.get('mint') || '').trim();
  if (!/^[A-Z0-9]{2,20}$/.test(coin)) {
    return NextResponse.json({ error: 'A valid Binance asset code is required.' }, { status: 400 });
  }
  if (!isSolanaAddress(mint)) return NextResponse.json({ error: 'A valid Solana mint address is required.' }, { status: 400 });

  const apiKey = process.env.BINANCE_API_KEY?.trim();
  const apiSecret = process.env.BINANCE_API_SECRET?.trim();
  if (!apiKey || !apiSecret) {
    return NextResponse.json({
      configured: false,
      coin,
      mint,
      networkChecks: [],
      message: 'Binance network verification needs server-side read-only API credentials. Add BINANCE_API_KEY and BINANCE_API_SECRET to the deployment environment.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const params = new URLSearchParams({ recvWindow: '5000', timestamp: String(Date.now()) });
    const signature = createHmac('sha256', apiSecret).update(params.toString()).digest('hex');
    params.set('signature', signature);
    const response = await fetch('https://api.binance.com/sapi/v1/capital/config/getall?' + params.toString(), {
      headers: { 'X-MBX-APIKEY': apiKey, accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      return NextResponse.json({
        configured: true,
        error: response.status === 401 || response.status === 403
          ? 'Binance rejected the API credentials or the key lacks read permission.'
          : response.status === 429
            ? 'Binance rate limit reached. Please retry shortly.'
            : 'Binance network configuration is temporarily unavailable.',
      }, { status: response.status === 429 ? 503 : 502, headers: { 'Cache-Control': 'no-store' } });
    }

    const coins = await response.json() as BinanceCoin[];
    const asset = Array.isArray(coins) ? coins.find(item => (item.coin || '').toUpperCase() === coin) : undefined;
    const networks = (asset?.networkList || []).filter(network => {
      const networkCode = (network.network || '').trim().toUpperCase();
      return networkCode === 'SOL' || networkCode === 'SOLANA' || /solana/i.test(network.name || '');
    });
    const networkChecks = networks.map(network => {
      const contractAddress = network.contractAddress?.trim() || '';
      const addressMatches = contractAddress
        ? contractAddress === mint
        : null;
      const depositEnabled = Boolean(network.depositEnable);
      const withdrawEnabled = Boolean(network.withdrawEnable);
      return {
        network: network.network || network.name || 'Solana',
        contractAddress: contractAddress || null,
        addressMatches,
        depositEnabled,
        withdrawEnabled,
        transferReady: addressMatches === true && depositEnabled && withdrawEnabled,
        withdrawFee: network.withdrawFee || null,
        minimumWithdrawal: network.withdrawMin || null,
      };
    });

    return NextResponse.json({
      configured: true,
      coin,
      mint,
      foundOnBinance: Boolean(asset),
      networkChecks,
      transferReady: networkChecks.some(network => network.transferReady),
      message: !asset
        ? 'This asset code was not found in Binance capital configuration.'
        : !networkChecks.length
          ? 'Binance does not currently report a Solana deposit/withdrawal network for this asset.'
          : networkChecks.some(network => network.transferReady)
            ? 'Binance reports an enabled Solana deposit and withdrawal network with a matching contract address.'
            : 'A Solana network is listed, but deposits, withdrawals or the exact contract-address match are not all verified.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { logError('binance-network', error); 
    const message = error instanceof Error && error.name === 'TimeoutError'
      ? 'Binance network verification timed out.'
      : 'Could not verify Binance network support.';
    return NextResponse.json({ error: message }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}

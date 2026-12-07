import { NextRequest, NextResponse } from 'next/server';
import { coinGeckoHeaders, coinGeckoUrl } from '@/lib/coingecko';

export const runtime = 'nodejs';
export const revalidate = 60;

type Ticker = {
  base?: string; target?: string; last?: number; volume?: number; trade_url?: string | null;
  trust_score?: string | null; bid_ask_spread_percentage?: number | null; timestamp?: string | null;
  converted_last?: { usd?: number }; converted_volume?: { usd?: number };
  market?: { identifier?: string; name?: string };
};
type TickerResponse = { tickers?: Ticker[] };

const SUPPORTED_EXCHANGES = new Set(['binance', 'okx', 'bybit', 'gdax']);

export async function GET(request: NextRequest) {
  const coinId = (request.nextUrl.searchParams.get('coinId') || '').trim();
  if (!/^[a-z0-9-]{1,100}$/i.test(coinId)) {
    return NextResponse.json({ error: 'A valid CoinGecko coin ID is required.' }, { status: 400 });
  }

  try {
    const params = new URLSearchParams({
      order: 'volume_desc',
      page: '1',
      depth: 'true',
      exchange_ids: 'binance,okx,bybit,gdax',
    });
    const response = await fetch(coinGeckoUrl('/coins/' + encodeURIComponent(coinId) + '/tickers?' + params.toString()), {
      headers: coinGeckoHeaders(),
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      return NextResponse.json({
        error: response.status === 429
          ? 'CoinGecko rate limit reached. Please retry shortly.'
          : 'Exchange ticker data is unavailable for this CoinGecko asset.',
      }, { status: response.status === 429 ? 503 : 502 });
    }

    const payload = await response.json() as TickerResponse;
    const markets = (payload.tickers || [])
      .filter(ticker => SUPPORTED_EXCHANGES.has((ticker.market?.identifier || '').toLowerCase()))
      .map(ticker => ({
        exchange: ticker.market?.name || ticker.market?.identifier || 'Exchange',
        exchangeId: (ticker.market?.identifier || '').toLowerCase(),
        pair: [ticker.base, ticker.target].filter(Boolean).join('/'),
        priceUsd: Number(ticker.converted_last?.usd || 0),
        volume24hUsd: Number(ticker.converted_volume?.usd || 0),
        bidAskSpreadPct: Number(ticker.bid_ask_spread_percentage || 0),
        trustScore: ticker.trust_score || 'unknown',
        lastTradeAt: ticker.timestamp || null,
        tradeUrl: ticker.trade_url || null,
      }))
      .filter(ticker => ticker.priceUsd > 0 && ticker.volume24hUsd >= 0)
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd);

    return NextResponse.json({
      coinId,
      source: 'CoinGecko exchange tickers',
      fetchedAt: new Date().toISOString(),
      markets,
      message: markets.length ? '' : 'No supported centralized-exchange tickers were returned for this asset.',
      limitation: 'These tickers are associated with the CoinGecko coin ID. They do not prove that the exchange supports Solana deposits or withdrawals for the same asset representation.',
    }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
  } catch {
    return NextResponse.json({ error: 'Could not load centralized-exchange markets.' }, { status: 502 });
  }
}

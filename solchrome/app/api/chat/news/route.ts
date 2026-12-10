import { NextResponse } from 'next/server';
import { getMarketNews, type NewsItem } from '@/lib/news';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ''), key } : null;
}

async function assertSupabaseResponse(response: Response, action: string) {
  if (response.ok) return;
  const body = await response.text();
  if (body.includes('PGRST205') || body.includes('42P01')) {
    throw new Error('Supabase is connected, but the chat tables are missing. Run supabase-chat.sql in the Supabase SQL Editor.');
  }
  if (response.status === 401 || response.status === 403) {
    if (body.includes('row-level security policy')) {
      throw new Error('Supabase blocked the news-bot write. Re-run supabase-chat.sql to apply the chat insert policy.');
    }
    let detail = '';
    try {
      const payload = JSON.parse(body);
      if (typeof payload.message === 'string') detail = payload.message;
    } catch {}
    throw new Error(`${action}: ${detail || 'Supabase rejected the credentials or table permissions. Check the project URL, API key, and RLS policies.'}`);
  }
  throw new Error(`${action} (Supabase returned HTTP ${response.status}).`);
}

type MarketTone = 'bullish' | 'bearish' | 'neutral';

function getMarketTone(items: NewsItem[]): MarketTone {
  const bullishTerms = /\b(?:surge[sd]?|gain(?:s|ed)?|rise(?:s|n|en|ing)?|rall(?:y|ies|ied)|bull(?:ish)?|higher|jump(?:s|ed|ing)?|uptrend|breakout|record high|all.time high|inflows?|approv(?:al|ed)|adopt(?:ion|ed|s)?|positive|rebound(?:s|ed|ing)?|recover(?:y|s|ed|ing)?|climb(?:s|ed|ing)?|soar(?:s|ed|ing)?|launch(?:es|ed)?|partnership)\b/i;
  const bearishTerms = /\b(?:fall(?:s|en|ing)?|drop(?:s|ped|ping)?|plung(?:e|es|ed|ing)|crash(?:es|ed|ing)?|bear(?:ish)?|lower|downtrend|slide(?:s|d|ing)?|declin(?:e|es|ed|ing)|loss(?:es)?|sell.off|liquidations?|hacks?|exploits?|outflows?|rejection|lawsuit|warning|risk|fear|ban(?:ned)?|breach|bankruptcy)\b/i;
  let bullish = 0;
  let bearish = 0;

  for (const item of items) {
    if (item.source === 'CoinGecko') continue;
    const hasBullishSignal = bullishTerms.test(item.title);
    const hasBearishSignal = bearishTerms.test(item.title);
    if (hasBullishSignal && !hasBearishSignal) bullish += 1;
    if (hasBearishSignal && !hasBullishSignal) bearish += 1;
  }

  if (bullish > bearish) return 'bullish';
  if (bearish > bullish) return 'bearish';
  return 'neutral';
}

export async function POST() {
  const db = config();
  if (!db) return NextResponse.json(
    { error: 'News bot is not configured. Add SUPABASE_URL and the server-only SUPABASE_SERVICE_ROLE_KEY.' },
    { status: 503 },
  );

  try {
    const latestResponse = await fetch(db.url + '/rest/v1/chat_messages?author_role=eq.news_bot&order=created_at.desc&limit=1&select=created_at,content', {
      headers: { apikey: db.key, Authorization: 'Bearer ' + db.key },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    await assertSupabaseResponse(latestResponse, 'Could not check the news briefing schedule');
    if (latestResponse.ok) {
      const latest = await latestResponse.json();
      if (latest[0]?.created_at) {
        const ageMinutes = (Date.now() - Date.parse(latest[0].created_at)) / 60000;
        const hasCurrentFormat = typeof latest[0].content === 'string'
          && /^[🟢🔴⚪] 30-Minute Market Briefing/.test(latest[0].content);
        if (hasCurrentFormat && Number.isFinite(ageMinutes) && ageMinutes >= 0 && ageMinutes < 30) {
          return NextResponse.json({ ok: true, published: false, reason: 'cooldown' });
        }
      }
    }

    const news = await getMarketNews();
    if (!news.length) return NextResponse.json({ ok: true, published: false, reason: 'no-headlines' });

    const trending = news.filter(item => item.source === 'CoinGecko').slice(0, 3);
    const headlines = news.filter(item => item.source !== 'CoinGecko').slice(0, 3);
    const tone = getMarketTone(headlines);
    const indicator = tone === 'bullish' ? '🟢' : tone === 'bearish' ? '🔴' : '⚪';
    const trendingLines = trending.map((item, index) => {
      const title = item.title.replace(/ is trending on CoinGecko$/i, '');
      return `${index + 1}. ${title}${item.url ? ' — ' + item.url : ''}`;
    });
    const headlineLines = headlines.map(item =>
      `• ${item.title}${item.url ? ' — ' + item.url + ' (' + item.source + ')' : ''}`,
    );
    const content = [
      `${indicator} 30-Minute Market Briefing`,
      '',
      '🔥 Trending on CoinGecko:',
      ...trendingLines,
      '',
      '📰 Top News:',
      ...headlineLines,
    ].join('\n');
    const response = await fetch(db.url + '/rest/v1/chat_messages', {
      method: 'POST',
      headers: {
        apikey: db.key,
        Authorization: 'Bearer ' + db.key,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify([{
        author_name: 'SolChrome News Bot',
        author_role: 'news_bot',
        content,
        tags: ['news', 'coingecko', 'solana'],
      }]),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    await assertSupabaseResponse(response, 'Could not publish news briefing');
    return NextResponse.json({ ok: true, published: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not publish news briefing.' },
      { status: 502 },
    );
  }
}

import { NextResponse } from 'next/server';
import { getMarketNews } from '@/lib/news';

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

export async function POST() {
  const db = config();
  if (!db) return NextResponse.json(
    { error: 'News bot is not configured. Add SUPABASE_URL and the server-only SUPABASE_SERVICE_ROLE_KEY.' },
    { status: 503 },
  );

  try {
    const latestResponse = await fetch(db.url + '/rest/v1/chat_messages?author_role=eq.news_bot&order=created_at.desc&limit=1&select=created_at', {
      headers: { apikey: db.key, Authorization: 'Bearer ' + db.key },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    await assertSupabaseResponse(latestResponse, 'Could not check the news briefing schedule');
    if (latestResponse.ok) {
      const latest = await latestResponse.json();
      if (latest[0]?.created_at) {
        const ageMinutes = (Date.now() - Date.parse(latest[0].created_at)) / 60000;
        if (Number.isFinite(ageMinutes) && ageMinutes >= 0 && ageMinutes < 30) {
          return NextResponse.json({ ok: true, published: false, reason: 'cooldown' });
        }
      }
    }

    const news = await getMarketNews();
    if (!news.length) return NextResponse.json({ ok: true, published: false, reason: 'no-headlines' });

    const content = '30-minute market briefing:\n' + news.slice(0, 6).map((item, index) =>
      `${index + 1}. ${item.title}${item.url ? ' — ' + item.url : ''} (${item.source})`,
    ).join('\n');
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

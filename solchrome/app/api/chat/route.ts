import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  return url && key ? { url: url.replace(/\/$/, ''), key } : null;
}

function setupResponse() {
  return NextResponse.json(
    { error: 'Shared chat is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY, then run supabase-chat.sql.' },
    { status: 503 },
  );
}

async function supabaseFetch(path: string, init: RequestInit = {}) {
  const config = supabaseConfig();
  if (!config) throw new Error('CHAT_NOT_CONFIGURED');
  const headers = new Headers(init.headers);
  headers.set('apikey', config.key);
  headers.set('Authorization', 'Bearer ' + config.key);
  headers.set('Accept', 'application/json');
  if (init.method && init.method !== 'GET') headers.set('Content-Type', 'application/json');
  return fetch(config.url + '/rest/v1/' + path, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(10000) });
}

async function assertSupabaseResponse(response: Response, action: string) {
  if (response.ok) return;
  const body = await response.text();
  if (body.includes('PGRST205') || body.includes('42P01')) {
    throw new Error('Supabase is connected, but the chat tables are missing. Run supabase-chat.sql in the Supabase SQL Editor.');
  }
  if (response.status === 401 || response.status === 403) {
    if (body.includes('row-level security policy')) {
      throw new Error('Supabase blocked this chat write. Re-run supabase-chat.sql to apply the chat insert policy.');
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

export async function GET() {
  if (!supabaseConfig()) return setupResponse();
  try {
    const [messageResponse, reactionResponse] = await Promise.all([
      supabaseFetch('chat_messages?select=id,author_name,author_role,content,tags,created_at&author_role=eq.member&order=created_at.desc&limit=100'),
      supabaseFetch('chat_reactions?select=message_id,reaction'),
    ]);
    await assertSupabaseResponse(messageResponse, 'Could not load shared chat');
    await assertSupabaseResponse(reactionResponse, 'Could not load shared chat');
    const messages = await messageResponse.json();
    const reactions = await reactionResponse.json();
    const counts = new Map<string, { like: number; dislike: number }>();
    for (const row of reactions) {
      const current = counts.get(row.message_id) || { like: 0, dislike: 0 };
      if (row.reaction === 'like') current.like += 1;
      if (row.reaction === 'dislike') current.dislike += 1;
      counts.set(row.message_id, current);
    }
    return NextResponse.json({
      messages: messages.map((message: any) => ({ ...message, reactions: counts.get(message.id) || { like: 0, dislike: 0 } })).reverse(),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load shared chat.' }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  if (!supabaseConfig()) return setupResponse();
  try {
    const body = await request.json();
    const content = String(body.content || '').trim().slice(0, 500);
    const authorName = String(body.authorName || 'Guest').trim().slice(0, 40) || 'Guest';
    if (!content) return NextResponse.json({ error: 'Enter a message.' }, { status: 400 });
    const tags = [...new Set([...content.matchAll(/(?:^|\s)[#@]([\w-]+)/g)].map(match => match[1].toLowerCase()))].slice(0, 8);
    const response = await supabaseFetch('chat_messages', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify([{ author_name: authorName, author_role: 'member', content, tags }]),
    });
    await assertSupabaseResponse(response, 'Could not publish chat message');
    const messages = await response.json();
    return NextResponse.json({ message: messages[0] }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not publish chat message.' }, { status: 502 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { withSession } from '@/lib/auth';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  return url && key ? { url: url.replace(/\/$/, ''), key } : null;
}

function setupResponse() {
  return NextResponse.json(
    { error: 'Chat is not set up on this server.' },
    { status: 503 },
  );
}

async function supabaseFetch(path: string, init: RequestInit = {}, token?: string) {
  const config = supabaseConfig();
  if (!config) throw new Error('CHAT_NOT_CONFIGURED');
  const headers = new Headers(init.headers);
  headers.set('apikey', config.key);
  headers.set('Authorization', 'Bearer ' + (token || config.key));
  headers.set('Accept', 'application/json');
  if (init.method && init.method !== 'GET') headers.set('Content-Type', 'application/json');
  return fetch(config.url + '/rest/v1/' + path, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(10000) });
}

// These messages are for the server log. Visitors only see that chat is unavailable.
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

// Counted in the database. Until supabase-chat-moderation.sql has been run, rows are counted here.
async function reactionCounts(ids: string[]) {
  const counts = new Map<string, { like: number; dislike: number }>();
  if (!ids.length) return counts;
  const counted = await supabaseFetch('rpc/reaction_counts', { method: 'POST', body: JSON.stringify({ p_ids: ids }) });
  if (counted.ok) {
    for (const row of await counted.json()) counts.set(row.message_id, { like: Number(row.likes), dislike: Number(row.dislikes) });
    return counts;
  }
  if (counted.status !== 404) await assertSupabaseResponse(counted, 'Could not load shared chat');
  const rows = await supabaseFetch('chat_reactions?select=message_id,reaction&message_id=in.(' + ids.join(',') + ')');
  await assertSupabaseResponse(rows, 'Could not load shared chat');
  for (const row of await rows.json()) {
    const current = counts.get(row.message_id) || { like: 0, dislike: 0 };
    if (row.reaction === 'like') current.like += 1;
    if (row.reaction === 'dislike') current.dislike += 1;
    counts.set(row.message_id, current);
  }
  return counts;
}

export async function GET() {
  if (!supabaseConfig()) return setupResponse();
  try {
    const messageResponse = await supabaseFetch('chat_messages?select=id,author_name,author_role,content,tags,created_at&author_role=eq.member&order=created_at.desc&limit=100');
    await assertSupabaseResponse(messageResponse, 'Could not load shared chat');
    const messages = await messageResponse.json();
    const counts = await reactionCounts(messages.map((message: any) => message.id));
    return NextResponse.json({
      messages: messages.map((message: any) => ({ ...message, reactions: counts.get(message.id) || { like: 0, dislike: 0 } })).reverse(),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logError('chat', error);
    return NextResponse.json({ error: 'Chat could not be loaded right now.' }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  if (!supabaseConfig()) return setupResponse();
  return withSession(request, 'post', async session => {
    const body = await request.json();
    const content = String(body.content || '').trim().slice(0, 500);
    const authorName = String(body.authorName || 'Guest').trim().slice(0, 40) || 'Guest';
    if (!content) return NextResponse.json({ error: 'Enter a message.' }, { status: 400 });
    if ((content.match(/https?:\/\/|www\./gi) || []).length > 1) {
      return NextResponse.json({ error: 'A message can contain only one link.' }, { status: 400 });
    }
    // The browser picks the ID, so retrying after a timeout cannot create a second copy.
    const id = String(body.id || '');
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: 'Invalid message.' }, { status: 400 });
    }
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const recent = await supabaseFetch('chat_messages?select=id&limit=1&author_name=eq.' + encodeURIComponent(authorName)
      + '&content=eq.' + encodeURIComponent(content) + '&created_at=gte.' + since + '&id=neq.' + id);
    await assertSupabaseResponse(recent, 'Could not publish chat message');
    if ((await recent.json()).length) return NextResponse.json({ error: 'That message was just posted.' }, { status: 409 });
    const tags = [...new Set([...content.matchAll(/(?:^|\s)[#@]([\w-]+)/g)].map(match => match[1].toLowerCase()))].slice(0, 8);
    const response = await supabaseFetch('chat_messages', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify([{ id, author_name: authorName, author_role: 'member', content, tags }]),
    }, session?.accessToken);
    if (!response.ok && (await response.clone().text()).includes('NAME_TAKEN')) {
      return NextResponse.json({ error: 'That display name belongs to someone else.' }, { status: 409 });
    }
    await assertSupabaseResponse(response, 'Could not publish chat message');
    const messages = await response.json();
    return NextResponse.json({ message: messages[0] }, { status: 201 });
  }, error => {
    logError('chat', error);
    return NextResponse.json({ error: 'Your message could not be posted right now.' }, { status: 502 });
  });
}

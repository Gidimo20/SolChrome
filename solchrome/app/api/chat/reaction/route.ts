import { NextRequest, NextResponse } from 'next/server';
import { withSession } from '@/lib/auth';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  return url && key ? { url: url.replace(/\/$/, ''), key } : null;
}

export async function POST(request: NextRequest) {
  const db = config();
  if (!db) return NextResponse.json({ error: 'Shared chat is not configured.' }, { status: 503 });
  return withSession(request, 'react', async session => {
    const body = await request.json();
    const messageId = String(body.messageId || '');
    const userKey = String(session?.userId || body.userKey || '').trim().slice(0, 80);
    const reaction = ['like', 'dislike', 'none'].includes(body.reaction) ? String(body.reaction) : '';
    if (!messageId || !userKey || !reaction) return NextResponse.json({ error: 'Invalid reaction.' }, { status: 400 });
    const send = (path: string, payload: unknown, prefer: string) => fetch(db.url + '/rest/v1/' + path, {
      method: 'POST',
      headers: { apikey: db.key, Authorization: 'Bearer ' + (session?.accessToken || db.key), 'Content-Type': 'application/json', Prefer: prefer },
      body: JSON.stringify(payload), cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    if (reaction === 'none') {
      const cleared = await send('rpc/clear_reaction', { p_message: messageId, p_user: userKey }, 'return=minimal');
      if (!cleared.ok) throw new Error('Could not remove reaction. HTTP ' + cleared.status);
      return NextResponse.json({ ok: true });
    }
    let response = await send('rpc/set_reaction', { p_message: messageId, p_user: userKey, p_reaction: reaction }, 'return=minimal');
    // The function does not exist until supabase-chat-moderation.sql has been run.
    if (response.status === 404) {
      response = await send('chat_reactions?on_conflict=message_id,user_key', { message_id: messageId, user_key: userKey, reaction }, 'resolution=merge-duplicates,return=minimal');
    }
    if (!response.ok) throw new Error('Could not save reaction.');
    return NextResponse.json({ ok: true });
  }, error => {
    logError('chat/reaction', error);
    return NextResponse.json({ error: 'Could not save reaction.' }, { status: 502 });
  });
}

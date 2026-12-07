import { NextRequest, NextResponse } from 'next/server';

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
  try {
    const body = await request.json();
    const messageId = String(body.messageId || '');
    const userKey = String(body.userKey || '').trim().slice(0, 80);
    const reaction = body.reaction === 'dislike' ? 'dislike' : body.reaction === 'like' ? 'like' : '';
    if (!messageId || !userKey || !reaction) return NextResponse.json({ error: 'Invalid reaction.' }, { status: 400 });
    const response = await fetch(db.url + '/rest/v1/chat_reactions?on_conflict=message_id,user_key', {
      method: 'POST',
      headers: {
        apikey: db.key,
        Authorization: 'Bearer ' + db.key,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({ message_id: messageId, user_key: userKey, reaction }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Could not save reaction.');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not save reaction.' }, { status: 502 });
  }
}

import { createHmac } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withSession } from '@/lib/auth';
import { logError } from '@/lib/logger';
import { visitorIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ error: 'Shared chat is not configured.' }, { status: 503 });
  return withSession(request, 'report', async session => {
    const body = await request.json();
    const messageId = String(body.messageId || '');
    // Three reports hide a message, so a guest is counted by connection, not by an ID their browser
    // could invent. Only a keyed hash of the address is stored.
    const reporter = session?.userId || 'ip-' + createHmac('sha256', key).update(visitorIp(request.headers)).digest('hex').slice(0, 40);
    if (!messageId) return NextResponse.json({ error: 'Invalid report.' }, { status: 400 });
    const response = await fetch(url + '/rest/v1/rpc/report_message', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000),
      headers: { apikey: key, Authorization: 'Bearer ' + (session?.accessToken || key), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ p_message: messageId, p_reporter: reporter }),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return NextResponse.json({ ok: true });
  }, error => {
    logError('chat-report', error);
    return NextResponse.json({ error: 'Reporting is not available right now.' }, { status: 502 });
  });
}

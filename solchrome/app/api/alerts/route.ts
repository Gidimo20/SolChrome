import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { alertsConfig, store } from '@/lib/alert-store';
import { parseAlertConfig } from '@/lib/alerts';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ available: Boolean(alertsConfig()) }, { headers: { 'Cache-Control': 'no-store' } });
}

// Saves the watchlist and returns a link; alerts start only when the person presses Start in Telegram.
export async function POST(request: NextRequest) {
  const config = alertsConfig();
  if (!config) return NextResponse.json({ error: 'Telegram alerts are not set up on this server.' }, { status: 503 });
  const body = parseAlertConfig(await request.json().catch(() => null));
  if (!body) return NextResponse.json({ error: 'Add between one and five tokens with valid settings.' }, { status: 400 });
  try {
    const code = randomBytes(24).toString('base64url');
    await store(config, 'alert_subscriptions', { method: 'POST', body: JSON.stringify({ code, config: body }) });
    return NextResponse.json({ link: `https://t.me/${config.botName}?start=${code}` });
  } catch (error) {
    logError('alerts-create', error);
    return NextResponse.json({ error: 'Could not set up alerts right now.' }, { status: 502 });
  }
}

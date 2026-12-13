import { NextRequest, NextResponse } from 'next/server';
import { alertsConfig, sameSecret, sendTelegram, store } from '@/lib/alert-store';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Telegram calls this when someone messages the bot.
export async function POST(request: NextRequest) {
  const config = alertsConfig();
  if (!config || !sameSecret(request.headers.get('x-telegram-bot-api-secret-token') || '', config.webhookSecret)) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  }
  try {
    const message = (await request.json())?.message;
    const chatId = message?.chat?.type === 'private' ? String(message.chat.id) : '';
    const [command, code] = String(message?.text || '').trim().split(/\s+/);
    if (!chatId) return NextResponse.json({ ok: true });

    if (command === '/stop') {
      await store(config, 'alert_subscriptions?chat_id=eq.' + chatId, { method: 'DELETE' });
      await sendTelegram(config, chatId, 'Alerts stopped and your subscription deleted.');
    } else if (command === '/start' && /^[\w-]{32}$/.test(code || '')) {
      const pending = await store(config, 'alert_subscriptions?select=code&chat_id=is.null&code=eq.' + code);
      if (!pending.length) {
        await sendTelegram(config, chatId, 'That link has expired. Create a new one on SolChrome.');
      } else {
        // One subscription per chat: the newest watchlist replaces the old one.
        await store(config, 'alert_subscriptions?chat_id=eq.' + chatId, { method: 'DELETE' });
        await store(config, 'alert_subscriptions?code=eq.' + code, { method: 'PATCH', body: JSON.stringify({ chat_id: chatId }) });
        await sendTelegram(config, chatId, 'Alerts are on. Send /stop at any time to end them.');
      }
    } else {
      await sendTelegram(config, chatId, 'Create alerts from the Arbitrage page on SolChrome. Send /stop to end them.');
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    logError('telegram-webhook', error);
    // A 500 makes Telegram deliver the update again.
    return NextResponse.json({ error: 'Try again.' }, { status: 500 });
  }
}

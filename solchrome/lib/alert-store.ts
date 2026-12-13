import { timingSafeEqual } from 'node:crypto';

export function sameSecret(given: string, expected: string) {
  const [a, b] = [Buffer.from(given), Buffer.from(expected)];
  return a.length === b.length && timingSafeEqual(a, b);
}

// Subscriptions hold Telegram chat IDs, so this table is closed to the public key
// and reached only with the service role key, which never leaves the server.
export function alertsConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const botName = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '');
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!url || !serviceKey || !botToken || !botName || !webhookSecret) return null;
  return { url, serviceKey, botToken, botName, webhookSecret };
}
export type AlertsConfigured = NonNullable<ReturnType<typeof alertsConfig>>;

export async function store(config: AlertsConfigured, path: string, init: RequestInit = {}) {
  const response = await fetch(config.url + '/rest/v1/' + path, {
    ...init, cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: {
      apikey: config.serviceKey, Authorization: 'Bearer ' + config.serviceKey,
      'Content-Type': 'application/json', Prefer: 'return=representation', ...init.headers,
    },
  });
  if (!response.ok) throw new Error('Alert storage returned HTTP ' + response.status);
  const body = await response.text();
  return body ? JSON.parse(body) : [];
}

// 'blocked' means the person stopped the bot; 'rejected' that Telegram refused it;
// 'unknown' that it may or may not have arrived.
export async function sendTelegram(config: AlertsConfigured, chatId: string, text: string): Promise<'sent' | 'blocked' | 'rejected' | 'unknown'> {
  try {
    const response = await fetch(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
    });
    return response.ok ? 'sent' : response.status === 403 ? 'blocked' : response.status >= 500 ? 'unknown' : 'rejected';
  } catch {
    return 'unknown';
  }
}

// Run once after deploying: npm run live:telegram-webhook -- https://your-site.example
import { loadEnvFile } from 'node:process';
try { loadEnvFile('.env'); } catch {}
const site = process.argv[2]?.replace(/\/$/, '');
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret } = process.env;
if (!site?.startsWith('https://') || !token || !secret) {
  console.error('Usage: npm run live:telegram-webhook -- https://site  (needs TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET)');
  process.exit(1);
}
const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ url: site + '/api/telegram', secret_token: secret, allowed_updates: ['message'] }),
});
console.log(response.status, (await response.json()).description);

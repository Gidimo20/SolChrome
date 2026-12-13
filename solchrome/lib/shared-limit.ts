// Counts requests in Upstash Redis so every server instance shares one limit.
// Without it, or if it cannot be reached, each instance falls back to its own counter.
import { takeToken } from './rate-limit';

export async function takeSharedToken(key: string, limit: number, windowMs: number) {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return takeToken(key, limit, windowMs);
  const seconds = Math.ceil(windowMs / 1000);
  const redisKey = `limit:${key}:${Math.floor(Date.now() / windowMs)}`;
  try {
    const response = await fetch(url + '/pipeline', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal: AbortSignal.timeout(1000),
      body: JSON.stringify([['INCR', redisKey], ['EXPIRE', redisKey, seconds]]),
    });
    const count = Number((await response.json())?.[0]?.result);
    if (!response.ok || !count) throw new Error('HTTP ' + response.status);
    return { allowed: count <= limit, retryAfterSeconds: seconds };
  } catch {
    return takeToken(key, limit, windowMs);
  }
}

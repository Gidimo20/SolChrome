// Counts requests in Supabase so every server instance shares one limit.
// Without it, or if it cannot be reached, each instance falls back to its own counter.
import { logError } from './logger';
import { takeToken } from './rate-limit';

// After a failure, skip the database for a while so requests are not slowed down by it.
const PAUSE_MS = 60_000;
let pausedUntil = 0;

async function hash(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function takeSharedToken(key: string, limit: number, windowMs: number) {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey || Date.now() < pausedUntil) return takeToken(key, limit, windowMs);
  const seconds = Math.ceil(windowMs / 1000);
  try {
    const response = await fetch(url + '/rest/v1/rpc/take_token', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(1000),
      headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_key: await hash(key), p_seconds: seconds }),
    });
    // 404 means supabase-rate-limits.sql has not been run.
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const count = Number(await response.json());
    if (!count) throw new Error('No count returned');
    return { allowed: count <= limit, retryAfterSeconds: seconds };
  } catch (error) {
    pausedUntil = Date.now() + PAUSE_MS;
    logError('rate-limit', error);
    return takeToken(key, limit, windowMs);
  }
}

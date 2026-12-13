// Fixed-window counter held in memory. Each server instance counts separately, so it blunts abuse
// but is not a hard global limit; use a shared store for that.
export const visitorIp = (headers: Headers) =>
  headers.get('x-real-ip') || headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';

type Window = { count: number; resetAt: number };
const windows = new Map<string, Window>();
const MAX_KEYS = 5000;

export function takeToken(key: string, limit: number, windowMs: number, now = Date.now()) {
  let current = windows.get(key);
  if (!current || current.resetAt <= now) {
    if (windows.size >= MAX_KEYS) {
      for (const [name, value] of windows) if (value.resetAt <= now) windows.delete(name);
      if (windows.size >= MAX_KEYS) windows.clear();
    }
    current = { count: 0, resetAt: now + windowMs };
    windows.set(key, current);
  }
  current.count += 1;
  return { allowed: current.count <= limit, retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000) };
}

import { NextRequest, NextResponse } from 'next/server';
import { takeToken, visitorIp } from '@/lib/rate-limit';
import { takeSharedToken } from '@/lib/shared-limit';

// Requests per minute for each visitor. Writes are much tighter than reads.
const limits: Array<[prefix: string, method: string, perMinute: number]> = [
  ['/api/chat/reaction', 'POST', 30],
  ['/api/chat/report', 'POST', 5],
  ['/api/chat/auth', 'POST', 5],
  ['/api/chat', 'POST', 5],
  ['/api/alerts', 'POST', 5],
  ['/api/trade', 'POST', 10],
  // All bot updates arrive from Telegram's few addresses, and each is checked against a secret.
  ['/api/telegram', 'POST', 600],
  ['/api/wallet', 'GET', 20],
  ['/api/holdings', 'GET', 20],
  ['/api/rugcheck', 'GET', 20],
  ['/api/asset-markets', 'GET', 60],
  ['/api/', 'GET', 120],
  ['/api/', 'POST', 20],
];

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const rule = limits.find(([prefix, method]) => path.startsWith(prefix) && request.method === method);
  if (!rule) return NextResponse.next();
  // Writes and costly lookups share one count across servers. Other requests are counted in memory, which adds no delay.
  const take = rule[0] === '/api/' ? takeToken : takeSharedToken;
  const { allowed, retryAfterSeconds } = await take(visitorIp(request.headers) + ' ' + rule[0] + ' ' + rule[1], rule[2], 60_000);
  if (allowed) return NextResponse.next();
  return NextResponse.json(
    { error: 'Too many requests. Please wait a moment and try again.' },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } },
  );
}

export const config = { matcher: '/api/:path*' };

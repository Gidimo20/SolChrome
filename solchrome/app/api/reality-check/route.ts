import { NextResponse } from 'next/server';
import { readChecks, scoreboardConfig, summarize, WINDOW_HOURS } from '@/lib/reality-check';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  const config = scoreboardConfig();
  if (!config) return NextResponse.json({ configured: false }, { headers });
  try {
    return NextResponse.json({ configured: true, windowHours: WINDOW_HOURS, ...summarize(await readChecks(config)) }, { headers });
  } catch (error) {
    logError('reality-check', error);
    return NextResponse.json({ error: 'The scoreboard cannot be read right now.' }, { status: 503, headers });
  }
}

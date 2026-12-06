import { NextResponse } from 'next/server';
import { getSolPrice } from '@/lib/birdeye';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const result = await getSolPrice();
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Price providers unavailable' }, { status: 503 });
  }
}

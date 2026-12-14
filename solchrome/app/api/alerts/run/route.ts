import { NextRequest, NextResponse } from 'next/server';
import { GET as assetMarkets } from '@/app/api/asset-markets/route';
import { alertsConfig, sameSecret, sendTelegram, store } from '@/lib/alert-store';
import { alertText, decideAlert, type AlertConfig } from '@/lib/alerts';
import { type AssetMarkets, type Estimate } from '@/lib/estimates';
import { logError } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Subscription = { code: string; chat_id: string; config: AlertConfig; above: Record<string, boolean> };
// Each scan takes up to nine Jupiter quotes, and Jupiter allows 30 to 60 a minute.
const MAX_SCANS = 10;

// Called on a schedule with "Authorization: Bearer <CRON_SECRET>".
export async function GET(request: NextRequest) {
  const config = alertsConfig();
  const secret = process.env.CRON_SECRET?.trim();
  if (!config || !secret || !sameSecret(request.headers.get('authorization') || '', 'Bearer ' + secret)) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 401 });
  }
  try {
    const expired = new Date(Date.now() - 3_600_000).toISOString();
    await store(config, 'alert_subscriptions?chat_id=is.null&created_at=lt.' + expired, { method: 'DELETE' });
    // Longest unchecked first, so everyone gets a turn when there are more than one run can cover.
    const subscriptions: Subscription[] = await store(config, 'alert_subscriptions?chat_id=not.is.null&order=checked_at.asc.nullsfirst&limit=100');
    const scans = new Map<string, Estimate | null>();
    const started = Date.now();
    let sent = 0, checked = 0, limited = false;

    for (const subscription of subscriptions) {
      if (limited || Date.now() - started > 45_000 || scans.size >= MAX_SCANS) break;
      const { assets, size, minimum, cost } = subscription.config;
      const above = { ...subscription.above };
      let blocked = false;
      for (const asset of assets) {
        const params = new URLSearchParams({ mint: asset.mint, tradeSizeUsd: String(size), networkCostUsd: String(cost ?? '') });
        const key = params.toString();
        if (!scans.has(key)) {
          const response = await assetMarkets(new NextRequest(new URL('/api/asset-markets?' + key, request.nextUrl.origin)));
          const data = response.ok ? await response.json() as AssetMarkets : null;
          // Stop here; this person keeps their place at the front of the next run.
          if (data?.rateLimited) { limited = true; break; }
          scans.set(key, data?.estimate || null);
        }
        const estimate = scans.get(key);
        const decision = decideAlert(Boolean(above[asset.mint]), estimate?.estimatedNetProfitUsd, minimum);
        const wasAbove = above[asset.mint] || false;
        above[asset.mint] = decision.above;
        if (!decision.send) continue;
        // Recorded before sending, so a crash or timeout can never send the same alert twice.
        await store(config, 'alert_subscriptions?code=eq.' + subscription.code, { method: 'PATCH', body: JSON.stringify({ above }) });
        const result = await sendTelegram(config, subscription.chat_id,
          alertText(asset.symbol, estimate!.buyVenue, estimate!.sellVenue, estimate!.estimatedNetProfitUsd, size, asset.mint, request.nextUrl.origin));
        if (result === 'sent') sent += 1;
        else logError('alerts-send', result, { mint: asset.mint });
        if (result === 'rejected') above[asset.mint] = wasAbove;
        if (result === 'blocked') { blocked = true; break; }
      }
      if (limited) break;
      checked += 1;
      if (blocked) {
        // The person blocked the bot, so their chat ID is no longer needed.
        await store(config, 'alert_subscriptions?code=eq.' + subscription.code, { method: 'DELETE' });
        continue;
      }
      await store(config, 'alert_subscriptions?code=eq.' + subscription.code, { method: 'PATCH', body: JSON.stringify({ above, checked_at: new Date().toISOString() }) });
    }
    return NextResponse.json({ subscriptions: subscriptions.length, checked, sent });
  } catch (error) {
    logError('alerts-run', error);
    return NextResponse.json({ error: 'Alert run failed.' }, { status: 502 });
  }
}

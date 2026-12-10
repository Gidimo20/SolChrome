import { getSolMarketSnapshot } from '@/lib/live-market-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  const encoder = new TextEncoder();
  let stopped = false;
  let previousPrice = 0;
  let currentPrice = 0;
  let transitionStarted = Date.now();
  let lastSourceAt = '';
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => { if (!stopped) controller.enqueue(encoder.encode('data: ' + JSON.stringify(payload) + '\n\n')); };
      const tick = async () => {
        try {
          const data = await getSolMarketSnapshot();
          if (data.sourceUpdatedAt !== lastSourceAt) {
            previousPrice = currentPrice || data.price;
            currentPrice = data.price;
            transitionStarted = Date.now();
            lastSourceAt = data.sourceUpdatedAt;
          }
          const progress = Math.min(1, Math.max(0, (Date.now() - transitionStarted) / 12_000));
          const interpolated = previousPrice + (currentPrice - previousPrice) * progress;
          send({ ...data, price: interpolated, emittedAt: new Date().toISOString(), source: 'CoinGecko', live: true });
        } catch {
          // Keep last good server snapshot. The client also retains its last good value.
          if (currentPrice > 0) send({ price: currentPrice, change24h: 0, volume24h: 0, marketCap: 0, sparkline: [], sourceUpdatedAt: lastSourceAt, emittedAt: new Date().toISOString(), source: 'CoinGecko', live: false });
        }
      };
      await tick();
      const timer = setInterval(tick, 1000);
      const heartbeat = setInterval(() => { if (!stopped) controller.enqueue(encoder.encode(': keep-alive\n\n')); }, 15000);
      const stop = () => { stopped = true; clearInterval(timer); clearInterval(heartbeat); try { controller.close(); } catch {} };
      // The request signal is aborted when the browser closes the stream.
      (globalThis as any).__solchromeStreamStop = stop;
    },
    cancel() { stopped = true; },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' } });
}

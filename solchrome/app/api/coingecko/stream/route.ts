import { getSolMarketSnapshot } from '@/lib/live-market-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let previousPrice = 0;
  let currentPrice = 0;
  let transitionStarted = Date.now();
  let lastSourceAt = '';
  let lastGood: Awaited<ReturnType<typeof getSolMarketSnapshot>> | null = null;
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => { if (!stopped) controller.enqueue(encoder.encode('data: ' + JSON.stringify(payload) + '\\n\\n')); };
      const tick = async () => {
        try {
          const data = await getSolMarketSnapshot();
          lastGood = data;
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
          if (lastGood && currentPrice > 0) send({ ...lastGood, price: currentPrice, emittedAt: new Date().toISOString(), source: 'CoinGecko', live: false });
        }
      };
      await tick();
      if (stopped) return;
      timer = setInterval(tick, 1000);
      heartbeat = setInterval(() => { if (!stopped) controller.enqueue(encoder.encode(': keep-alive\\n\\n')); }, 15000);
    },
    cancel() {
      stopped = true;
      if (timer) clearInterval(timer);
      if (heartbeat) clearInterval(heartbeat);
    },
  });
  request.signal.addEventListener('abort', () => {
    stopped = true;
    if (timer) clearInterval(timer);
    if (heartbeat) clearInterval(heartbeat);
  }, { once: true });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' } });
}

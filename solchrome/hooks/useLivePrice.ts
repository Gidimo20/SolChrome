'use client';
import { useEffect, useState } from 'react';

// Streams the last price of a Binance pair. Returns null when there is no pair or no connection,
// so callers fall back to their normal polled price.
export function useLivePrice(pair: string | null) {
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    setPrice(null);
    if (!pair || !/^[A-Z0-9]{5,20}$/i.test(pair)) return;
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let delay = 1000;
    let stopped = false;
    const connect = () => {
      if (stopped || document.hidden) return;
      const opened = new WebSocket('wss://data-stream.binance.vision/ws/' + pair.toLowerCase() + '@miniTicker');
      socket = opened;
      socket.onmessage = event => {
        const next = Number(JSON.parse(event.data).c);
        if (next > 0) { setPrice(next); delay = 1000; }
      };
      socket.onclose = () => {
        // An older connection finishing its close must not disturb the one that replaced it.
        if (socket !== opened) return;
        setPrice(null);
        if (stopped || document.hidden) return;
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30_000);
      };
    };
    const visibility = () => {
      clearTimeout(retry);
      if (document.hidden) socket?.close();
      else if (!socket || socket.readyState > WebSocket.OPEN) connect();
    };
    connect();
    document.addEventListener('visibilitychange', visibility);
    return () => { stopped = true; clearTimeout(retry); document.removeEventListener('visibilitychange', visibility); socket?.close(); };
  }, [pair]);
  return price;
}

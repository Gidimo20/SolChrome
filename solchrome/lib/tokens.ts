// Shapes CoinGecko market rows for the overview. Pure, so it can be tested without a network.
import { NATIVE_SOL } from './wallet';

export type MarketRow = {
  id?: string; name?: string; symbol?: string; image?: string | null; current_price?: number | null; market_cap?: number | null;
  total_volume?: number | null; price_change_percentage_24h?: number | null; sparkline_in_7d?: { price?: number[] };
};
export type TopToken = {
  id: string; mint: string; name: string; symbol: string; image: string | null; priceUsd: number;
  change24hPct: number | null; marketCapUsd: number | null; volume24hUsd: number; week: number[];
};

// Tokens that only mirror something else say nothing about what is moving.
const MIRRORS = new Set(['DAI', 'EURC', 'UXD', 'JLP', 'WSOL']);
function mirrors(symbol: string, price: number, change: number | null) {
  return MIRRORS.has(symbol) || symbol.includes('USD') || symbol.includes('BTC') || symbol.endsWith('ETH') || (symbol !== 'SOL' && symbol.endsWith('SOL'))
    || (Math.abs(price - 1) < 0.02 && Math.abs(change ?? 0) < 0.5);
}

// Keeps the first and last points, so the line still starts and ends where the week did.
export function thin(values: number[], count = 28) {
  if (values.length <= count) return values;
  return Array.from({ length: count }, (_, index) => values[Math.round(index * (values.length - 1) / (count - 1))]);
}

export function topTokens(rows: MarketRow[], mintFor: (id: string) => string | undefined, limit = 20): TopToken[] {
  return rows.flatMap(row => {
    const mint = row.id === 'solana' ? NATIVE_SOL : mintFor(row.id || '');
    const price = Number(row.current_price), symbol = (row.symbol || '').toUpperCase();
    const change = row.price_change_percentage_24h == null ? null : Number(row.price_change_percentage_24h);
    if (!row.id || !mint || !symbol || !(price > 0) || mirrors(symbol, price, change)) return [];
    return [{
      id: row.id, mint, name: row.name || symbol, symbol, image: row.image || null, priceUsd: price, change24hPct: change,
      marketCapUsd: row.market_cap || null, volume24hUsd: Number(row.total_volume) || 0,
      week: thin((row.sparkline_in_7d?.price || []).filter(Number.isFinite)),
    }];
  }).slice(0, limit);
}

export type Tile<T> = { item: T; x: number; y: number; width: number; height: number };

// Squarified treemap: fills width x height with blocks whose areas match their weights,
// starting a new row whenever adding a block would make the row more stretched.
export function treemap<T>(items: T[], weight: (item: T) => number, width: number, height: number): Tile<T>[] {
  const sorted = items.filter(item => weight(item) > 0).sort((a, b) => weight(b) - weight(a));
  const total = sorted.reduce((sum, item) => sum + weight(item), 0);
  if (!total || width <= 0 || height <= 0) return [];
  const scale = width * height / total;
  const tiles: Tile<T>[] = [];
  let x = 0, y = 0, w = width, h = height, start = 0;
  while (start < sorted.length) {
    const side = Math.min(w, h);
    let end = start, area = 0, worst = Infinity;
    while (end < sorted.length) {
      const next = area + weight(sorted[end]) * scale, thick = next / side;
      const ratio = Math.max(...[sorted[start], sorted[end]].map(item => { const length = weight(item) * scale / thick; return Math.max(length / thick, thick / length); }));
      if (ratio > worst) break;
      worst = ratio; area = next; end++;
    }
    const thick = area / side;
    let offset = 0;
    for (const item of sorted.slice(start, end)) {
      const length = weight(item) * scale / thick;
      tiles.push(w >= h ? { item, x, y: y + offset, width: thick, height: length } : { item, x: x + offset, y, width: length, height: thick });
      offset += length;
    }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    start = end;
  }
  return tiles;
}

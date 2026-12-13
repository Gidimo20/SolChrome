// Rules for Telegram alerts, kept free of network calls so they can be tested.
import { isSolanaAddress } from './solana';

export type AlertAsset = { mint: string; coinId: string; symbol: string };
export type AlertConfig = { assets: AlertAsset[]; size: number; minimum: number; fee: number };

const within = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

export function parseAlertConfig(input: unknown): AlertConfig | null {
  const body = input as Partial<AlertConfig> | null;
  if (!body || !Array.isArray(body.assets) || !body.assets.length || body.assets.length > 5) return null;
  if (!within(body.size, 10, 100000) || !within(body.minimum, 0, 100000) || !within(body.fee, 0, 1000)) return null;
  const assets = body.assets.map(asset => ({ mint: String(asset?.mint), coinId: String(asset?.coinId), symbol: String(asset?.symbol).slice(0, 20) }));
  if (!assets.every(asset => isSolanaAddress(asset.mint) && /^[a-z0-9-]{1,100}$/i.test(asset.coinId))) return null;
  return { assets, size: body.size!, minimum: body.minimum!, fee: body.fee! };
}

// Send once when a token crosses the threshold, and again only after it has dropped back below.
export function decideAlert(wasAbove: boolean, net: number | null | undefined, minimum: number) {
  // No estimate is not the same as "below": keep the previous state until there is a real figure.
  if (net === null || net === undefined) return { send: false, above: wasAbove };
  const above = net >= minimum;
  return { send: above && !wasAbove, above };
}

export function alertText(symbol: string, buy: string, sell: string, net: number, size: number, mint: string, site: string) {
  return `SolChrome: ${symbol}\nEstimated net $${net.toFixed(2)} on $${size}\nBuy on ${buy}\nSell on ${sell}\n${site}/token/${mint}\n\nA snapshot, not a guarantee. Transfer costs are not included. Send /stop to end alerts.`;
}

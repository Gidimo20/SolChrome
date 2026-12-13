export function usd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—';
  const size = Math.abs(value);
  const digits = size === 0 || size >= 1 ? { maximumFractionDigits: 2 } : { minimumSignificantDigits: 2, maximumSignificantDigits: 5 };
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', ...digits }).format(value);
}

// Profit and loss is always shown to the cent.
export const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);

export function compactUsd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value) || value === 0) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(value);
}

export const percent = (value: number | null | undefined, digits = 2) =>
  value == null || !Number.isFinite(value) ? '—' : (value > 0 ? '+' : '') + value.toFixed(digits) + '%';

export const shortAddress = (value: string) => value.slice(0, 5) + '…' + value.slice(-4);

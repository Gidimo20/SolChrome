import { PublicKey } from '@solana/web3.js';

export function isValidSolanaAddress(value: string | null | undefined): value is string {
  if (!value || value.length < 32 || value.length > 44) return false;
  try { new PublicKey(value); return true; } catch { return false; }
}

export function formatUsd(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits }).format(value);
}

export function shortenAddress(value: string, edge = 4): string {
  return value.length <= edge * 2 ? value : value.slice(0, edge) + '…' + value.slice(-edge);
}

// What a wallet holds and what it is roughly worth. Pure, so it can be tested.
import { NATIVE_SOL } from './wallet';

export type TokenAccounts = { value?: Array<{ account?: { data?: { parsed?: { info?: { mint?: string; tokenAmount?: { uiAmountString?: string; decimals?: number } } } } } }> };
export type TokenInfo = { name: string; symbol: string; image: string | null; priceUsd: number | null; reserveUsd: number | null; coinId: string | null };
export type Holding = {
  mint: string; amount: number; name: string; symbol: string; image: string | null; coinId: string | null;
  valueUsd: number | null; thin: boolean;
};

// Below this, a price can be invented by whoever made the pool, so it is not added to a total.
export const MIN_RESERVE_USD = 10_000;

export function balances(lamports: number, accounts: TokenAccounts[]) {
  const totals = new Map<string, number>();
  if (lamports > 0) totals.set(NATIVE_SOL, lamports / 1e9);
  for (const row of accounts.flatMap(list => list.value || [])) {
    const info = row.account?.data?.parsed?.info;
    const amount = Number(info?.tokenAmount?.uiAmountString);
    // A single unit with no decimals is an NFT.
    if (!info?.mint || !(amount > 0) || (info.tokenAmount?.decimals === 0 && amount === 1)) continue;
    totals.set(info.mint, (totals.get(info.mint) || 0) + amount);
  }
  return totals;
}

export function priceHoldings(totals: Map<string, number>, known: Map<string, TokenInfo>) {
  const holdings: Holding[] = [...totals].map(([mint, amount]) => {
    const info = known.get(mint);
    const price = info?.priceUsd;
    const reserve = info?.reserveUsd ?? 0;
    // Nor is a holding worth more than the other half of its pools: it could never be sold for that.
    const thin = price != null && (reserve < MIN_RESERVE_USD || price * amount > reserve / 2);
    return { mint, amount, name: info?.name || 'Unknown token', symbol: info?.symbol || '', image: info?.image || null,
      coinId: info?.coinId || null, valueUsd: price == null ? null : price * amount, thin };
  }).sort((a, b) => Number(a.thin) - Number(b.thin) || (b.valueUsd ?? -1) - (a.valueUsd ?? -1));
  const counted = holdings.filter(item => item.valueUsd !== null && !item.thin);
  return { holdings, totalUsd: counted.length ? counted.reduce((sum, item) => sum + item.valueUsd!, 0) : null, leftOut: holdings.length - counted.length };
}

// Jupiter's build endpoint: the one that can be limited to a single DEX. Server only.
import { RateLimitError } from './arbitrage';

type Instruction = { programId: string; accounts: Array<{ pubkey: string; isSigner: boolean; isWritable: boolean }>; data: string };
export type Build = {
  outAmount?: string; otherAmountThreshold?: string; priceImpactPct?: string;
  routePlan?: Array<{ swapInfo?: { label?: string } }>;
  computeBudgetInstructions?: Instruction[]; setupInstructions?: Instruction[]; swapInstruction?: Instruction;
  cleanupInstruction?: Instruction | null; otherInstructions?: Instruction[];
  addressesByLookupTableAddress?: Record<string, string[]> | null;
  blockhashWithMetadata?: { blockhash: number[]; lastValidBlockHeight: number };
};
export type { Instruction };

// Quoting needs some wallet address, so estimates use the all-zero one.
export const NOBODY = '11111111111111111111111111111111';

const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

export async function jupiterBuild({ inputMint, outputMint, amount, dexes, taker = NOBODY, slippageBps = 50, maxAccounts }: {
  inputMint: string; outputMint: string; amount: string; dexes?: string[]; taker?: string; slippageBps?: number; maxAccounts?: number;
}): Promise<Build | null> {
  const params = new URLSearchParams({ inputMint, outputMint, amount, slippageBps: String(slippageBps), taker });
  if (dexes) params.set('dexes', dexes.join(','));
  if (maxAccounts) params.set('maxAccounts', String(maxAccounts));
  const headers: Record<string, string> = { accept: 'application/json' };
  if (process.env.JUPITER_API_KEY) headers['x-api-key'] = process.env.JUPITER_API_KEY;
  for (let attempt = 0; ; attempt++) {
    // Never cached: an old quote shows profit that does not exist.
    const response = await fetch('https://api.jup.ag/swap/v2/build?' + params, { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (response.status === 429) {
      // Short bursts are limited too, and that clears in seconds.
      const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000 - Date.now();
      if (attempt < 2 && reset <= 11_000) { await wait(Math.max(1000, reset + 250)); continue; }
      throw new RateLimitError();
    }
    // 400 is Jupiter's "no routes found".
    if (response.status === 400) return null;
    if (!response.ok) throw new Error('Jupiter answered HTTP ' + response.status);
    return await response.json() as Build;
  }
}

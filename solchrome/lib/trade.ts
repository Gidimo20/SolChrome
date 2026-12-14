// Puts the buy and the sell into one unsigned transaction, so both happen or neither does. Server only.
import { AddressLookupTableAccount, ComputeBudgetProgram, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { SOLANA_USDC_MINT, VENUES, type Venue } from './arbitrage';
import { jupiterBuild, type Build, type Instruction } from './jupiter';
import { rpc } from './rpc';

// A refusal the person can be told about. Anything else is a fault.
export class TradeRefused extends Error {}

const MAX_BYTES = 1232;
// Keeps each swap small enough for both to fit in one transaction.
const MAX_ACCOUNTS = 30;
const BUY_SLIPPAGE_BPS = 10;
// Stops a spiking network from charging an unreasonable priority fee.
const MAX_PRICE_MICROLAMPORTS = 1_000_000;

// The loosest sell slippage that still returns `required`, or null when the quote does not reach it.
export function sellSlippageBps(quotedOut: bigint, required: bigint): number | null {
  if (required <= 0n || quotedOut < required) return null;
  return Number((quotedOut - required) * 10_000n / quotedOut);
}

const toInstruction = (instruction: Instruction) => new TransactionInstruction({
  programId: new PublicKey(instruction.programId),
  keys: instruction.accounts.map(account => ({ pubkey: new PublicKey(account.pubkey), isSigner: account.isSigner, isWritable: account.isWritable })),
  data: Buffer.from(instruction.data, 'base64'),
});

const legInstructions = (leg: Build) =>
  [...leg.setupInstructions || [], leg.swapInstruction!, ...leg.otherInstructions || [], ...leg.cleanupInstruction ? [leg.cleanupInstruction] : []].map(toInstruction);

function priorityPrice(leg: Build) {
  // Instruction 3 of the compute budget program sets the price, as a little-endian u64.
  const data = (leg.computeBudgetInstructions || []).map(item => Buffer.from(item.data, 'base64')).find(bytes => bytes[0] === 3 && bytes.length >= 9);
  return data ? Math.min(MAX_PRICE_MICROLAMPORTS, Number(data.readBigUInt64LE(1))) : 0;
}

export function assemble(wallet: string, legs: Build[], computeUnits: number): VersionedTransaction {
  const tables = new Map<string, string[]>(legs.flatMap(leg => Object.entries(leg.addressesByLookupTableAddress || {})));
  const lookups = [...tables].map(([key, addresses]) => new AddressLookupTableAccount({
    key: new PublicKey(key),
    state: { deactivationSlot: (1n << 64n) - 1n, lastExtendedSlot: 0, lastExtendedSlotStartIndex: 0, addresses: addresses.map(address => new PublicKey(address)) },
  }));
  const message = new TransactionMessage({
    payerKey: new PublicKey(wallet),
    recentBlockhash: new PublicKey(Uint8Array.from(legs[0].blockhashWithMetadata!.blockhash)).toBase58(),
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityPrice(legs[0]) }),
      ...legs.flatMap(legInstructions),
    ],
  }).compileToV0Message(lookups);
  // The visitor's wallet must be the only signature asked for.
  if (message.header.numRequiredSignatures !== 1) throw new TradeRefused('This route needs a second signer, so it cannot be sent from your wallet alone.');
  return new VersionedTransaction(message);
}

function encode(transaction: VersionedTransaction): string {
  let bytes: Uint8Array | null = null;
  try { bytes = transaction.serialize(); } catch { /* web3.js throws when it is far too large */ }
  if (!bytes || bytes.length > MAX_BYTES) throw new TradeRefused('These two swaps are too large to fit in one transaction, so they cannot be made safely.');
  return Buffer.from(bytes).toString('base64');
}

// A token that takes a fee on transfer would leave less than was bought, and the sell could then
// spend tokens the wallet already held.
async function assertPlainToken(mint: string) {
  const account = await rpc<{ value?: { data?: { parsed?: { type?: string; info?: { extensions?: Array<{ extension?: string }> } } } } }>('getAccountInfo', [mint, { encoding: 'jsonParsed' }]);
  const parsed = account?.value?.data?.parsed;
  if (parsed?.type !== 'mint') throw new TradeRefused('This token could not be checked, so no trade was prepared.');
  if (parsed.info?.extensions?.some(item => item.extension === 'transferFeeConfig' || item.extension === 'transferHook')) {
    throw new TradeRefused('This token charges or runs code on every transfer, so it cannot be traded this way.');
  }
}

export async function buildTrade({ wallet, mint, buyVenue, sellVenue, sizeAtoms, requiredAtoms }: {
  wallet: string; mint: string; buyVenue: string; sellVenue: string; sizeAtoms: bigint; requiredAtoms: bigint;
}) {
  const find = (name: string): Venue => {
    const venue = VENUES.find(item => item.name === name);
    if (!venue) throw new TradeRefused('Unknown DEX.');
    return venue;
  };
  const [buyOn, sellOn] = [find(buyVenue), find(sellVenue)];
  if (buyOn === sellOn || mint === SOLANA_USDC_MINT) throw new TradeRefused('Choose two different DEXs and a token other than USDC.');
  await assertPlainToken(mint);

  const swap = async (inputMint: string, outputMint: string, amount: string, venue: Venue, slippageBps: number) => {
    const build = await jupiterBuild({ inputMint, outputMint, amount, dexes: venue.labels, taker: wallet, slippageBps, maxAccounts: MAX_ACCOUNTS });
    if (!build?.swapInstruction || !build.otherAmountThreshold || !build.outAmount || !build.blockhashWithMetadata) {
      throw new TradeRefused(venue.name + ' has no route for this trade right now.');
    }
    return build;
  };
  const gone = 'The gap has closed: selling would now return less than your minimum. Nothing was sent.';
  const buy = await swap(SOLANA_USDC_MINT, mint, sizeAtoms.toString(), buyOn, BUY_SLIPPAGE_BPS);
  // Only the tokens the buy is certain to deliver are sold, so nothing already held is touched.
  const tokens = buy.otherAmountThreshold!;
  const probe = await swap(mint, SOLANA_USDC_MINT, tokens, sellOn, 0);
  const slippage = sellSlippageBps(BigInt(probe.outAmount!), requiredAtoms);
  if (slippage === null) throw new TradeRefused(gone);
  const sell = await swap(mint, SOLANA_USDC_MINT, tokens, sellOn, slippage);
  // The sell's own threshold is what the chain enforces, so it is checked rather than assumed.
  if (BigInt(sell.otherAmountThreshold!) < requiredAtoms) throw new TradeRefused(gone);

  const legs = [buy, sell];
  const trial = encode(assemble(wallet, legs, 1_400_000));
  const simulation = await rpc<{ value?: { err?: unknown; unitsConsumed?: number } }>('simulateTransaction', [trial, { encoding: 'base64', sigVerify: false }]);
  if (!simulation?.value) throw new TradeRefused('The trade could not be tested on Solana, so it was not offered for signing.');
  if (simulation.value.err) throw new TradeRefused('A test run of this trade failed. Check your wallet has enough USDC, plus a little SOL for fees. Prices may also have moved.');
  const units = Math.min(1_400_000, Math.ceil((simulation.value.unitsConsumed || 600_000) * 1.2));

  return {
    transaction: encode(assemble(wallet, legs, units)),
    minimumReceivedUsd: Number(sell.otherAmountThreshold) / 1_000_000,
    expectedReceivedUsd: Number(sell.outAmount) / 1_000_000,
  };
}

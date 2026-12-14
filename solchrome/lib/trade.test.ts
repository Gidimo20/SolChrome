import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, VersionedTransaction } from '@solana/web3.js';
import { SOLANA_USDC_MINT } from './arbitrage';
import { buildTrade, sellSlippageBps, TradeRefused } from './trade';

const key = () => Keypair.generate().publicKey.toBase58();
const wallet = key(), mint = key(), program = key();

test('the sell slippage never allows less than the required amount', () => {
  assert.equal(sellSlippageBps(1_010_000n, 1_000_000n), 99);
  assert.equal(sellSlippageBps(1_000_000n, 1_000_000n), 0);
  assert.equal(sellSlippageBps(999_999n, 1_000_000n), null);
});

// Jupiter and the Solana node, faked. The sale pays `pays` atoms of USDC.
function world(context: TestContext, { pays = 1_010_000_000n, extensions = [] as string[], fails = false } = {}) {
  const sold: string[] = [];
  context.mock.method(globalThis, 'fetch', async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    if (url.host === 'api.jup.ag') {
      const buying = url.searchParams.get('inputMint') === SOLANA_USDC_MINT;
      if (!buying) sold.push(url.searchParams.get('amount')!);
      const out = buying ? 5_000_000n : pays;
      const bps = BigInt(url.searchParams.get('slippageBps')!);
      return Response.json({
        outAmount: String(out), otherAmountThreshold: String(out - out * bps / 10_000n),
        swapInstruction: { programId: program, accounts: [{ pubkey: wallet, isSigner: true, isWritable: true }], data: 'AQ==' },
        blockhashWithMetadata: { blockhash: Array(32).fill(7), lastValidBlockHeight: 1 },
      });
    }
    const { method } = JSON.parse(String(init.body));
    const result = method === 'getAccountInfo'
      ? { value: { data: { parsed: { type: 'mint', info: { extensions: extensions.map(extension => ({ extension })) } } } } }
      : { value: { err: fails ? 'InstructionError' : null, unitsConsumed: 100_000 } };
    return Response.json({ result });
  });
  return sold;
}
const trade = (requiredAtoms = 1_000_150_000n) => buildTrade({ wallet, mint, buyVenue: 'Raydium', sellVenue: 'Orca', sizeAtoms: 1_000_000_000n, requiredAtoms });

test('one transaction, signed only by the visitor, that sells only what the buy guarantees', async context => {
  const sold = world(context);
  const result = await trade();
  const transaction = VersionedTransaction.deserialize(Buffer.from(result.transaction, 'base64'));
  assert.equal(transaction.message.header.numRequiredSignatures, 1);
  assert.equal(transaction.message.staticAccountKeys[0].toBase58(), wallet);
  // Two compute budget instructions, then one swap for each leg.
  assert.equal(transaction.message.compiledInstructions.length, 4);
  assert.deepEqual(sold, ['4995000', '4995000']);
  assert.ok(result.minimumReceivedUsd >= 1000.15);
});

for (const [name, options, message] of [
  ['a trade that no longer pays is refused', { pays: 1_000_000_000n }, /gap has closed/],
  ['a token with a transfer fee is refused', { extensions: ['transferFeeConfig'] }, /every transfer/],
  ['a trade that fails its test run is not offered', { fails: true }, /test run/],
] as const) {
  test(name, async context => {
    world(context, { ...options, extensions: [...('extensions' in options ? options.extensions : [])] });
    await assert.rejects(trade(), (error: Error) => error instanceof TradeRefused && message.test(error.message));
  });
}

// DEX-to-DEX maths and venue rules. No network access, so it can be tested directly.

export const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const SOLANA_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

// `labels` are Jupiter's names for a DEX's pool programs; `poolId` matches GeckoTerminal's DEX IDs.
// Many market makers have no public pool index, so they are only found through Jupiter's own route.
export type Venue = { id: string; name: string; labels: string[]; poolId?: RegExp };
const dex = (name: string, labels: string[] = [name], poolId?: RegExp): Venue =>
  ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, labels, poolId });
// Every spot DEX Jupiter lists. Lending, perpetuals and request-for-quote desks are not DEXs.
export const VENUES: Venue[] = [
  dex('Raydium', ['Raydium', 'Raydium CLMM', 'Raydium CP'], /^raydium(?!-launchlab)/),
  dex('Orca', ['Whirlpool', 'Orca V2', 'Orca V1'], /^orca/),
  dex('Meteora', ['Meteora', 'Meteora DLMM', 'Meteora DLMM Pro', 'Meteora DAMM v2'], /^meteora(?!-dbc)/),
  dex('PumpSwap', ['Pump.fun Amm'], /^pumpswap/),
  dex('Manifest', ['Manifest'], /^manifest/),
  dex('HumidiFi', ['HumidiFi'], /^humidifi/),
  dex('ZeroFi', ['ZeroFi'], /^zerofi/),
  dex('PancakeSwap', ['PancakeSwap'], /^pancakeswap/),
  dex('Byreal', ['Byreal'], /^byreal/),
  dex('FluxBeam', ['FluxBeam'], /^fluxbeam/),
  dex('Saros', ['Saros', 'Saros DLMM'], /^saros/),
  dex('DexLab', ['DexLab'], /^dexlab/),
  dex('Heaven', ['Heaven'], /^heaven/),
  dex('Hadron', ['Hadron'], /^hadron/),
  dex('MetaDAO', ['MetaDAO'], /^metadao/),
  dex('Raydium Launchlab', ['Raydium Launchlab'], /^raydium-launchlab/),
  dex('Pump.fun', ['Pump.fun'], /^pump-fun/),
  dex('Meteora DBC', ['Dynamic Bonding Curve'], /^meteora-dbc/),
  dex('Virtuals', ['Virtuals'], /^virtuals/),
  dex('Boop.fun', ['Boop.fun'], /^boop/),
  dex('Moonit', ['Moonit'], /^moonit/),
  dex('Stabble', ['Stabble Stable Swap', 'Stabble Weighted Swap']),
  dex('Sanctum', ['Sanctum', 'Sanctum Infinity', 'Sanctum Prop S', 'Sanctum Reserve V2', 'Sanctum SOLS']),
  dex('Saber', ['Saber', 'Saber (Decimals)']),
  ...['BisonFi', 'SolFi V2', 'TesseraV', 'GoonFi V2', 'AlphaQ', 'Obsidian', 'Quantum', 'Scorch', 'Kipseli', 'Riptide',
    'BinaryFi', 'Aquifer', 'Archer', 'Denali', 'Deriverse', 'Flint', 'Flux', 'Gavel', 'Penguin', 'Perena', 'Quay',
    'TaurusFi', 'Trench', 'WhaleStreet', 'Scale Amm', 'Scale Vmm', 'Solayer', 'OpenBook V2', 'Invariant', 'Aldrin',
    'Mercurial', 'Bonkswap', 'Guacswap', '1DEX', 'Omnipair', 'Huma', 'Carrot', 'StepN'].map(name => dex(name)),
  dex('Perena Star V2'),
];

export type DexReference = {
  exchange: string; pair: string; priceUsd: number; liquidityUsd: number;
  volume24hUsd: number; poolUrl: string;
};

// Venues in Jupiter's best route come first, then those with the most liquidity for this token.
// Each venue costs two quotes, so only the first few are compared.
export function selectVenues(pools: DexReference[], routeLabels: string[] = [], max = 3, venues = VENUES): Venue[] {
  const liquidity = (venue: Venue) => Math.max(0, ...pools.filter(pool => venue.poolId?.test(pool.exchange)).map(pool => pool.liquidityUsd));
  const routed = (venue: Venue) => Number(venue.labels.some(label => routeLabels.includes(label)));
  return [...venues].sort((a, b) => routed(b) - routed(a) || liquidity(b) - liquidity(a)).slice(0, max);
}

// CoinGecko's price in the venue's deepest pool for this token, when it has one.
export function venuePoolPrice(pools: DexReference[], venueName: string): DexReference | null {
  const venue = VENUES.find(item => item.name === venueName);
  if (!venue) return null;
  return pools.filter(pool => venue.poolId?.test(pool.exchange)).sort((a, b) => b.liquidityUsd - a.liquidityUsd)[0] || null;
}

export type DexDexSpread = {
  buyVenue: string; sellVenue: string; buyPriceUsd: number; sellPriceUsd: number;
  grossSpreadUsdPerToken: number; grossSpreadPct: number;
  buyLiquidityUsd: number; sellLiquidityUsd: number;
  buyVolume24hUsd: number; sellVolume24hUsd: number;
  buyPoolUrl: string; sellPoolUrl: string;
  classification: 'INDICATIVE_DEX_POOL_PRICE_SPREAD_NOT_EXECUTABLE';
};

// A wider gap almost always means a broken price, not an opportunity.
export const MAX_PLAUSIBLE_SPREAD_PCT = 5;

export function getDexDexSpreads(markets: DexReference[]): DexDexSpread[] {
  const eligible = markets.filter(market => market.priceUsd > 0 && market.liquidityUsd >= 10000 && market.volume24hUsd >= 1000);
  const candidates: DexDexSpread[] = [];
  for (let i = 0; i < eligible.length; i++) {
    for (let j = i + 1; j < eligible.length; j++) {
      const first = eligible[i];
      const second = eligible[j];
      if (first.exchange === second.exchange) continue;
      const buy = first.priceUsd <= second.priceUsd ? first : second;
      const sell = buy === first ? second : first;
      const grossSpreadUsdPerToken = sell.priceUsd - buy.priceUsd;
      const grossSpreadPct = buy.priceUsd > 0 ? grossSpreadUsdPerToken / buy.priceUsd * 100 : 0;
      if (grossSpreadPct <= 0 || grossSpreadPct > MAX_PLAUSIBLE_SPREAD_PCT) continue;
      candidates.push({
        buyVenue: buy.exchange, sellVenue: sell.exchange,
        buyPriceUsd: buy.priceUsd, sellPriceUsd: sell.priceUsd,
        grossSpreadUsdPerToken, grossSpreadPct,
        buyLiquidityUsd: buy.liquidityUsd, sellLiquidityUsd: sell.liquidityUsd,
        buyVolume24hUsd: buy.volume24hUsd, sellVolume24hUsd: sell.volume24hUsd,
        buyPoolUrl: buy.poolUrl, sellPoolUrl: sell.poolUrl,
        classification: 'INDICATIVE_DEX_POOL_PRICE_SPREAD_NOT_EXECUTABLE',
      });
    }
  }
  return candidates.sort((a, b) => b.grossSpreadPct - a.grossSpreadPct).slice(0, 10);
}

// Base plus priority fees for two swaps. An assumption the visitor can change.
export const DEFAULT_NETWORK_COST_USD = 0.05;

const readCost = (value: string | null | undefined) => {
  const parsed = value?.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : null;
};

// The visitor's own figure wins, then the server setting, then the default.
export function resolveNetworkCost(requested: string | null | undefined, configured = process.env.SOLCHROME_NETWORK_COST_USD): number {
  return readCost(requested) ?? readCost(configured) ?? DEFAULT_NETWORK_COST_USD;
}

export type DexQuote = { outAmount: string; priceImpactPct?: string };
export type DexEstimate = {
  buyVenue: string; sellVenue: string; tradeSizeUsd: number; sellProceedsUsd: number;
  grossProfitUsd: number; grossProfitPct: number; networkCostUsd: number; estimatedNetProfitUsd: number;
  priceImpactPct: number | null; classification: 'SINGLE_DEX_JUPITER_QUOTES_NOT_ATOMIC';
};

export class RateLimitError extends Error {}

// Returns null for "this DEX cannot trade it" and throws when the question could not be asked.
export type Quote = (inputMint: string, outputMint: string, amount: string, venue: Venue) => Promise<DexQuote | null>;

export async function getDexEstimate({ mint, venues, tradeSizeUsd, networkCostUsd, quote }: {
  mint: string; venues: Venue[]; tradeSizeUsd: number; networkCostUsd: number; quote: Quote;
}): Promise<{ estimate: DexEstimate | null; warning: string; rateLimited: boolean }> {
  let rateLimited = false;
  let failed = false;
  const ask = (inputMint: string, outputMint: string, amount: string, venue: Venue) =>
    quote(inputMint, outputMint, amount, venue).catch(error => {
      if (error instanceof RateLimitError) rateLimited = true;
      else failed = true;
      return null;
    });
  const none = (warning: string) => ({ estimate: null, warning, rateLimited });
  const limited = 'Jupiter’s rate limit was reached, so the DEXs could not all be compared. Try again in a minute.';

  const amount = BigInt(Math.round(tradeSizeUsd * 1_000_000)).toString();
  const buys = (await Promise.all(venues.map(async venue => ({ venue, result: await ask(SOLANA_USDC_MINT, mint, amount, venue) }))))
    .flatMap(({ venue, result }) => result && BigInt(result.outAmount) > 0n ? [{ venue, result }] : [])
    .sort((a, b) => Number(BigInt(b.result.outAmount) - BigInt(a.result.outAmount)));
  if (rateLimited) return none(limited);
  if (!buys.length) return none(failed ? 'Jupiter quotes are unavailable right now.' : 'No supported DEX has a route to buy this token at this size.');

  // Every buy spends the same budget, so the best one receives the most tokens. It is sold on every
  // other venue. Only that venue itself needs the second-best buy, which keeps the quotes to a minimum.
  const [best, second] = buys;
  const pairs = venues.filter(venue => venue !== best.venue).map(sell => ({ buy: best, sell }));
  if (second) pairs.push({ buy: second, sell: best.venue });
  const sells = await Promise.all(pairs.map(async pair => ({ ...pair, result: await ask(mint, SOLANA_USDC_MINT, pair.buy.result.outAmount, pair.sell) })));
  // A missing venue could have been the best one, so a partial comparison is not shown.
  if (rateLimited) return none(limited);

  // Jupiter returns price impact as a fraction.
  const impact = (result: DexQuote) => result.priceImpactPct == null ? null : Math.abs(numeric(result.priceImpactPct)) * 100;
  const candidates = sells.flatMap(({ buy, sell, result }): DexEstimate[] => {
    const proceeds = result ? Number(result.outAmount) / 1_000_000 : 0;
    if (!result || proceeds <= 0) return [];
    const grossProfitUsd = proceeds - tradeSizeUsd;
    const impacts = [impact(buy.result), impact(result)];
    return [{
      buyVenue: buy.venue.name, sellVenue: sell.name, tradeSizeUsd, sellProceedsUsd: proceeds,
      grossProfitUsd, grossProfitPct: grossProfitUsd / tradeSizeUsd * 100, networkCostUsd,
      estimatedNetProfitUsd: grossProfitUsd - networkCostUsd,
      priceImpactPct: impacts[0] === null || impacts[1] === null ? null : impacts[0] + impacts[1],
      classification: 'SINGLE_DEX_JUPITER_QUOTES_NOT_ATOMIC',
    }];
  });
  const plausible = candidates.filter(item => item.grossProfitPct <= MAX_PLAUSIBLE_SPREAD_PCT)
    .sort((a, b) => b.estimatedNetProfitUsd - a.estimatedNetProfitUsd);
  if (plausible.length) return { estimate: plausible[0], warning: '', rateLimited };
  if (candidates.length) return none('The only results showed a gap above 5%, which is treated as bad data.');
  return none(failed ? 'Jupiter quotes are unavailable right now.' : 'No second DEX has a route to sell this token, so there is nothing to compare.');
}

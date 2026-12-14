// Turns raw pool trades into whale activity. Pure, so it can be tested without network access.
export type Token = { address: string; name: string; symbol: string; priceUsd: number };
export type PoolTrade = {
  wallet: string; signature: string; kind: 'buy' | 'sell'; usd: number;
  timestamp: string | null; venue: string; base: Token; quote: Token;
};
export type WhaleActivity = {
  wallet: string; direction: 'BUY' | 'SELL'; tokenName: string; tokenSymbol: string; tokenAddress: string;
  totalUsd: number; tradeCount: number; twoWay: boolean; signature: string; timestamp: string | null; venue: string;
};

const STABLES = new Set(['USDC', 'USDT', 'USDS', 'DAI', 'USDE', 'USDG', 'FDUSD', 'PYUSD', 'USD1', 'UXD']);

// Lesser-known dollar tokens are recognised by name plus a price close to one dollar.
export function isStable(token: Token) {
  const symbol = token.symbol.toUpperCase();
  return STABLES.has(symbol) || (symbol.includes('USD') && Math.abs(token.priceUsd - 1) < 0.02);
}

// Dollar values are only trustworthy when one side of the pool is a major, deeply traded token.
const SOL = 'So11111111111111111111111111111111111111112';
const MAJORS = new Set([
  SOL,
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
]);

export function classifyTrade(trade: PoolTrade): { direction: 'BUY' | 'SELL'; token: Token } | null {
  // GeckoTerminal's kind is relative to the pool's base token: buy means the wallet received base.
  const [received, paid] = trade.kind === 'buy' ? [trade.base, trade.quote] : [trade.quote, trade.base];
  if (isStable(received)) return isStable(paid) ? null : { direction: 'SELL', token: paid };
  // SOL is what most tokens are paid in, so a token swapped for SOL was sold, not "SOL bought".
  if (received.address === SOL && !isStable(paid)) return { direction: 'SELL', token: paid };
  return { direction: 'BUY', token: received };
}

export function groupWhaleTrades(trades: PoolTrade[], minimumUsd: number): WhaleActivity[] {
  const seen = new Set<string>();
  const groups = new Map<string, WhaleActivity>();
  for (const trade of trades) {
    if (trade.usd < minimumUsd || !trade.wallet || !trade.signature) continue;
    if (!MAJORS.has(trade.base.address) && !MAJORS.has(trade.quote.address)) continue;
    const result = classifyTrade(trade);
    if (!result || !result.token.address) continue;
    const id = trade.signature + ':' + result.token.address;
    if (seen.has(id)) continue;
    seen.add(id);
    const key = [trade.wallet, result.token.address, result.direction].join(':');
    const group = groups.get(key);
    if (!group) {
      groups.set(key, {
        wallet: trade.wallet, direction: result.direction, tokenName: result.token.name,
        tokenSymbol: result.token.symbol, tokenAddress: result.token.address, totalUsd: trade.usd,
        tradeCount: 1, twoWay: false, signature: trade.signature, timestamp: trade.timestamp, venue: trade.venue,
      });
      continue;
    }
    group.totalUsd += trade.usd;
    group.tradeCount += 1;
    if ((trade.timestamp || '') > (group.timestamp || '')) {
      Object.assign(group, { timestamp: trade.timestamp, signature: trade.signature, venue: trade.venue });
    }
  }
  // A wallet that bought and sold about the same amount is trading both ways, not taking a position.
  for (const group of groups.values()) {
    const other = groups.get([group.wallet, group.tokenAddress, group.direction === 'BUY' ? 'SELL' : 'BUY'].join(':'));
    group.twoWay = Boolean(other && Math.abs(other.totalUsd - group.totalUsd) <= group.totalUsd * 0.05);
  }
  return [...groups.values()].sort((a, b) => b.totalUsd - a.totalUsd);
}

const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

// Labels from what we can see ourselves. They describe activity and size, never who owns a wallet.
export function walletTags(group: WhaleActivity, all: WhaleActivity[], solBalance?: number): string[] {
  const tokens = new Set(all.filter(item => item.wallet === group.wallet).map(item => item.tokenAddress)).size;
  return [
    group.totalUsd >= 1_000_000 ? '$1M+' : '',
    group.tradeCount >= 3 && !group.twoWay ? (group.direction === 'BUY' ? 'Repeat buyer' : 'Repeat seller') : '',
    tokens > 1 ? tokens + ' tokens' : '',
    // An unknown balance adds no label, so it never reads as an empty wallet.
    solBalance !== undefined && solBalance >= 100 ? 'Holds ' + short.format(solBalance) + ' SOL' : '',
  ].filter(Boolean);
}

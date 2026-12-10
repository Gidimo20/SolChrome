export type TrendingCoin = { id: string; name: string; symbol: string; mint: string; image?: string | null; priceUsd: number | null; change24hPct: number | null; liquidityUsd: number; volume24hUsd: number; poolAddress: string; dex: string; coingeckoId?: string | null };
type TrendingTokensProps = { coins: TrendingCoin[]; message?: string; refreshing?: boolean; onRefresh?: () => void };
const money = (value: number | null) => value === null || !Number.isFinite(value) ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumSignificantDigits: 7 }).format(value);
const compact = (value: number) => value >= 1_000_000 ? '$' + (value/1_000_000).toFixed(2) + 'm' : '$' + (value/1_000).toFixed(0) + 'k';
export default function TrendingTokens({ coins, message, refreshing = false, onRefresh }: TrendingTokensProps) {
  return <section className="panel trending-panel">
    <div className="panel-head"><div><div className="eyebrow">SOLANA ON-CHAIN DISCOVERY</div><h2>Trending Solana assets</h2><p>Multichain assets appear only when they have a Solana mint and pool. Known wrapped assets require a matching CoinGecko ID and at least $5m in Solana pool liquidity.</p></div>
      <button type="button" className="refresh-btn" onClick={onRefresh} disabled={refreshing}>{refreshing ? 'Refreshing…' : '↻ Refresh'}</button></div>
    {coins.length ? <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[720px] border-collapse text-left">
      <thead><tr className="border-b border-[#263038] font-mono text-[9px] uppercase tracking-[0.08em] text-[#829098]"><th className="px-3 py-3 font-normal">#</th><th className="px-3 py-3 font-normal">Asset / Solana mint</th><th className="px-3 py-3 text-right font-normal">Price</th><th className="px-3 py-3 text-right font-normal">24h</th><th className="px-3 py-3 text-right font-normal">Pool liquidity</th><th className="px-3 py-3 text-right font-normal">24h volume</th><th className="px-3 py-3 text-right font-normal">DEX</th></tr></thead>
      <tbody>{coins.slice(0,12).map((coin,index)=><tr className="border-b border-[#202a31] text-[11px] transition-colors last:border-0 hover:bg-[#141d19]" key={coin.mint}>
        <td className="px-3 py-3 text-[#829098]">{index+1}</td>
        <td className="px-3 py-3"><a className="flex min-w-0 items-center gap-3 text-inherit no-underline hover:text-[#a8f36a]" href={`https://www.geckoterminal.com/solana/tokens/${encodeURIComponent(coin.mint)}`} target="_blank" rel="noreferrer">
          {coin.image ? <img className="h-8 w-8 rounded-full" src={coin.image} alt="" loading="lazy"/> : <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#1a2520] text-[10px] text-[#a8f36a]">{coin.symbol.slice(0,1)}</span>}
          <span className="min-w-0"><strong className="block truncate font-semibold">{coin.name}</strong><small className="mt-0.5 block text-[9px] text-[#829098]">{coin.symbol} · {coin.mint.slice(0,5)}…{coin.mint.slice(-4)}</small></span></a></td>
        <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-[#e5ece8]">{money(coin.priceUsd)}</td>
        <td className={`whitespace-nowrap px-3 py-3 text-right font-medium ${coin.change24hPct === null ? 'text-[#829098]' : coin.change24hPct >= 0 ? 'text-[#a8f36a]' : 'text-[#ff7b7b]'}`}>{coin.change24hPct === null ? '—' : `${coin.change24hPct > 0 ? '+' : ''}${coin.change24hPct.toFixed(2)}%`}</td>
        <td className="whitespace-nowrap px-3 py-3 text-right text-[#bdc8c1]">{compact(coin.liquidityUsd)}</td><td className="whitespace-nowrap px-3 py-3 text-right text-[#bdc8c1]">{compact(coin.volume24hUsd)}</td><td className="px-3 py-3 text-right text-[#bdc8c1]">{coin.dex}</td>
      </tr>)}</tbody></table></div> : <p className="empty-copy">{message || 'No trending Solana assets returned.'}</p>}
  </section>;
}

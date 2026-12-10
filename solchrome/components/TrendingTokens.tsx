export type TrendingCoin = {
  id: string;
  name: string;
  symbol: string;
  market_cap_rank?: number;
  thumb?: string;
  data?: {
    price?: number;
    price_change_percentage_24h?: { usd?: number };
    market_cap?: string;
    total_volume?: string;
    sparkline?: string;
  };
};

type TrendingTokensProps = { coins: TrendingCoin[]; message?: string; refreshing?: boolean; onRefresh?: () => void };

function formatPrice(price?: number) {
  if (typeof price !== 'number' || !Number.isFinite(price)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumSignificantDigits: 7,
  }).format(price);
}

export default function TrendingTokens({ coins, message, refreshing = false, onRefresh }: TrendingTokensProps) {
  return (
    <section className="panel trending-panel">
      <div className="panel-head">
        <div>
          <div className="eyebrow">MARKET DISCOVERY</div>
          <h2>Trending assets</h2>
          <p>CoinGecko trending markets. Trending is not a buy signal.</p>
        </div>
        <button type="button" className="refresh-btn" onClick={onRefresh} disabled={refreshing}>
          {refreshing ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </div>
      {coins.length ? (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#263038] font-mono text-[9px] uppercase tracking-[0.08em] text-[#829098]">
                <th className="px-3 py-3 font-normal">#</th>
                <th className="px-3 py-3 font-normal">Coin</th>
                <th className="px-3 py-3 text-right font-normal">Price</th>
                <th className="px-3 py-3 text-right font-normal">24h</th>
                <th className="px-3 py-3 text-right font-normal">Market cap</th>
                <th className="px-3 py-3 text-right font-normal">Volume (24h)</th>
                <th className="px-3 py-3 text-right font-normal">7d</th>
              </tr>
            </thead>
            <tbody>
              {coins.slice(0, 6).map((coin, index) => {
                const change = coin.data?.price_change_percentage_24h?.usd;
                const hasChange = typeof change === 'number' && Number.isFinite(change);
                return (
                  <tr className="border-b border-[#202a31] text-[11px] transition-colors last:border-0 hover:bg-[#141d19]" key={coin.id}>
                    <td className="px-3 py-3 text-[#829098]">{index + 1}</td>
                    <td className="px-3 py-3">
                      <a
                        className="flex min-w-0 items-center gap-3 text-inherit no-underline hover:text-[#a8f36a]"
                        href={`https://www.coingecko.com/en/coins/${encodeURIComponent(coin.id)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {coin.thumb ? (
                          <img className="h-8 w-8 rounded-full" src={coin.thumb} alt="" loading="lazy" />
                        ) : (
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#1a2520] text-[10px] text-[#a8f36a]">
                            {coin.symbol.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="min-w-0">
                          <strong className="block truncate font-semibold">{coin.name}</strong>
                          <small className="mt-0.5 block text-[9px] text-[#829098]">
                            {coin.symbol.toUpperCase()}
                            {coin.market_cap_rank ? ` · Rank #${coin.market_cap_rank}` : ''}
                          </small>
                        </span>
                      </a>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-[#e5ece8]">{formatPrice(coin.data?.price)}</td>
                    <td className={`whitespace-nowrap px-3 py-3 text-right font-medium ${hasChange ? change >= 0 ? 'text-[#a8f36a]' : 'text-[#ff7b7b]' : 'text-[#829098]'}`}>
                      {hasChange ? `${change > 0 ? '+' : ''}${change.toFixed(2)}%` : '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-[#bdc8c1]">{coin.data?.market_cap || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-[#bdc8c1]">{coin.data?.total_volume || '—'}</td>
                    <td className="px-3 py-3 text-right">
                      {coin.data?.sparkline ? (
                        <img className="ml-auto h-8 w-[88px]" src={coin.data.sparkline} alt={`${coin.name} 7-day price trend`} loading="lazy" />
                      ) : <span className="text-[#829098]">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="empty-copy">{message || 'No trending assets returned.'}</p>}
    </section>
  );
}

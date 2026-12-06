type TrendingCoin = { id: string; name: string; symbol: string; market_cap_rank?: number; data?: { price?: string; price_change_percentage_24h?: { usd?: number } } };
type TrendingTokensProps = { coins: TrendingCoin[]; message?: string; onRefresh?: () => void };

export default function TrendingTokens({ coins, message, onRefresh }: TrendingTokensProps) {
  return <section className="panel trending-panel"><div className="panel-head"><div><div className="eyebrow">MARKET DISCOVERY</div><h2>Trending assets</h2><p>CoinGecko trending search results. Not a buy signal.</p></div><button className="refresh-btn" onClick={onRefresh}>↻ Refresh</button></div>
    {coins.length ? <div className="trending-grid">{coins.slice(0,6).map((coin,index) => <div className="trending-item" key={coin.id}><span className="trend-rank">{index+1}</span><span className="trend-name"><strong>{coin.name}</strong><small>{coin.symbol.toUpperCase()}{coin.market_cap_rank ? ' · Rank #' + coin.market_cap_rank : ''}</small></span><span className="trend-price">{coin.data?.price || '—'}<small className={(coin.data?.price_change_percentage_24h?.usd || 0) >= 0 ? 'positive' : 'negative'}>{coin.data?.price_change_percentage_24h?.usd !== undefined ? coin.data.price_change_percentage_24h.usd.toFixed(2) + '%' : '—'}</small></span></div>)}</div> : <p className="empty-copy">{message || 'No trending assets returned.'}</p>}
  </section>;
}

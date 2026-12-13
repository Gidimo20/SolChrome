import SiteFrame from '@/components/SiteFrame';

export const metadata = { title: 'How SolChrome works' };

export default function Page() {
  return <SiteFrame><article className="prose">
    <h1>How SolChrome works</h1>
    <h2>Exchange to exchange</h2>
    <p>For your trade size we buy down the asks on one exchange and sell into the bids on another, comparing only books quoted in the same currency. USD, USDT and USDC count as one dollar.</p>
    <h2>Jupiter and exchange</h2>
    <p>We quote a swap through Jupiter on one side and walk an exchange order book on the other.</p>
    <h2>Net profit</h2>
    <p>Net subtracts an exchange trading fee, 0.10% per side unless you change it. It covers trading fees and nothing else.</p>
    <h2>What is filtered out</h2>
    <ul><li>Listings marked stale or unusual, with very low volume, or for a different token.</li><li>Order books more than 10% from the typical price.</li><li>Price gaps between pools above 5%.</li></ul>
    <h2>Whale activity</h2>
    <p>Recent trades of at least $100,000 from up to 12 busy pools, grouped by wallet and token. Stablecoin swaps are ignored. It is not a scan of the whole chain.</p>
    <h2>Wallets</h2>
    <p>Connecting is optional and view only: it shares your public address and nothing else. Holdings are read from the chain. A token is left out of the total when it has no price, its pools are under $10,000, or the holding is worth more than half of its pools.</p>
    <h2>Token safety</h2>
    <p>RugCheck is asked first. If it cannot answer, we show only on-chain facts: mint authority, freeze authority and the largest accounts. Large accounts can belong to pools or exchanges.</p>
    <h2>Limits</h2>
    <p>Requests are rate limited. Coverage depends on what data providers index.</p>
  </article></SiteFrame>;
}

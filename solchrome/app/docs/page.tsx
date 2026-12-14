import SiteFrame from '@/components/SiteFrame';

export const metadata = { title: 'How SolChrome works' };

export default function Page() {
  return <SiteFrame><article className="prose">
    <h1>How SolChrome works</h1>
    <h2>DEX to DEX</h2>
    <p>Only Solana decentralized exchanges are compared. For your trade size we ask Jupiter for a quote to buy with USDC on one DEX, then a quote to sell those tokens on another. Every spot DEX Jupiter routes through is supported. For each token we quote the few that matter most: those in Jupiter’s own best route, then those with the deepest pools. USDC counts as one dollar.</p>
    <h2>Net profit</h2>
    <p>The quotes already include pool fees and price impact. Net also subtracts network fees for both swaps, $0.05 unless you change it. The estimate quotes the two swaps separately, so prices can move before you trade. Failed transactions, MEV, token account rent and tax are not counted.</p>
    <h2>Trading</h2>
    <p>When the estimate shows a profit you can press “Make this trade”. Both swaps are put in one transaction, tested on Solana, then shown to you in your wallet. The chain cancels both if the sale would not return your trade size plus the network fees and minimum profit you set. Tokens that charge a fee on transfer are refused. A failed transaction still costs a network fee.</p>
    <h2>What is filtered out</h2>
    <ul><li>Results with a gap above 5%, which almost always means bad data.</li><li>Comparisons where a quote was refused for going over Jupiter’s limits, because a missing DEX could have been the best one.</li><li>Pool gaps above 5%, and pools with little liquidity or volume.</li></ul>
    <h2>Whale activity</h2>
    <p>Recent trades of at least $100,000 from up to 12 busy pools, grouped by wallet and token. Stablecoin swaps are ignored. It is not a scan of the whole chain.</p>
    <h2>Wallets</h2>
    <p>Connecting is optional and shares your public address. A signature is only ever asked for when you press “Make this trade”. Holdings are read from the chain. A token is left out of the total when it has no price, its pools are under $10,000, or the holding is worth more than half of its pools.</p>
    <h2>Token safety</h2>
    <p>RugCheck is asked first. If it cannot answer, we show only on-chain facts: mint authority, freeze authority and the largest accounts. Large accounts can belong to pools or exchanges.</p>
    <h2>Limits</h2>
    <p>Requests are rate limited. Coverage depends on what data providers index.</p>
  </article></SiteFrame>;
}

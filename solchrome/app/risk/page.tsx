import SiteFrame from '@/components/SiteFrame';

export const metadata = { title: 'Risk notice' };

export default function Page() {
  return <SiteFrame><article className="prose">
    <h1>Risk notice</h1>
    <h2>Trading risk</h2>
    <p>Digital assets can lose most or all of their value quickly. Only risk what you can afford to lose.</p>
    <h2>Why an estimate can turn into a loss</h2>
    <ul><li>Prices move between seeing an estimate and trading.</li><li>An estimate uses two separate quotes, so the price can move before you trade.</li><li>Bots can act on the same gap first, or trade around your swap (MEV).</li><li>Priority fees rise when the network is busy, and failed transactions still cost fees.</li><li>Pool liquidity can be withdrawn at any time.</li></ul>
    <h2>Trading here</h2>
    <p>“Make this trade” puts both swaps in one transaction that fails if the sale would not cover your purchase, network cost and minimum profit. A failed transaction still costs a network fee, and creating a token account costs a small deposit. That protection does not cover faults in the exchanges’ programs, in SolChrome, in your wallet or in the website being tampered with. Read what your wallet shows before you approve.</p>
    <h2>Token safety</h2>
    <p>A clean report does not mean a token is safe. Check the mint address yourself: many tokens copy popular names.</p>
  </article></SiteFrame>;
}

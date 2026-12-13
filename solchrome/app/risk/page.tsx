import SiteFrame from '@/components/SiteFrame';

export const metadata = { title: 'Risk notice' };

export default function Page() {
  return <SiteFrame><article className="prose">
    <h1>Risk notice</h1>
    <h2>Trading risk</h2>
    <p>Digital assets can lose most or all of their value quickly. Only risk what you can afford to lose.</p>
    <h2>Why an estimate can turn into a loss</h2>
    <ul><li>Prices move between seeing an estimate and trading.</li><li>Order books change and orders may fill partly.</li><li>Withdrawal, deposit, transfer and priority fees are not included.</li><li>An exchange may have deposits or withdrawals closed for that token or network.</li><li>Moving funds takes time.</li></ul>
    <h2>Token safety</h2>
    <p>A clean report does not mean a token is safe. Check the mint address yourself: many tokens copy popular names.</p>
  </article></SiteFrame>;
}

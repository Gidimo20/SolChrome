import MarketExplorer from '@/components/MarketExplorer';

export const metadata = { title: 'Markets' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Markets</h1><p>Solana tokens and tokenized assets. Open one for its chart, pools, arbitrage and safety.</p></div>
    <MarketExplorer />
  </>;
}

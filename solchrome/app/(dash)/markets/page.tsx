import Attribution from '@/components/Attribution';
import MarketExplorer from '@/components/MarketExplorer';

export const metadata = { title: 'Markets' };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = typeof q === 'string' ? q.slice(0, 100) : '';
  return <>
    <div className="page-head"><h1>Markets</h1><p>Solana tokens and tokenized assets. Open one for its chart, pools, arbitrage and safety.</p></div>
    <MarketExplorer key={query} initial={query} />
    <Attribution />
  </>;
}

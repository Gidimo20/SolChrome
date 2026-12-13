import PriceChart from '@/components/PriceChart';
import Trending from '@/components/Trending';

export const metadata = { title: 'Overview' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Overview</h1><p>SOL price and what is moving on Solana.</p></div>
    <div className="stack"><PriceChart coinId="solana" title="SOL / USD" /><Trending /></div>
  </>;
}

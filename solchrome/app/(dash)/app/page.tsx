import Attribution from '@/components/Attribution';
import Overview from '@/components/Overview';
import Trending from '@/components/Trending';

export const metadata = { title: 'Overview' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Overview</h1><p>What is moving on Solana right now.</p></div>
    <div className="stack"><Overview /><Trending /></div>
    <Attribution />
  </>;
}

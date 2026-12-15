import Attribution from '@/components/Attribution';
import WhaleList from '@/components/WhaleList';

export const metadata = { title: 'Whale activity' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Whale activity</h1><p>Large trades in the busiest Solana pools.</p></div>
    <WhaleList />
    <Attribution />
  </>;
}

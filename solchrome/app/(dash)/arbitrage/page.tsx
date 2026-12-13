import Radar from '@/components/Radar';
import { WatchlistPanel } from '@/components/Watchlist';

export const metadata = { title: 'Arbitrage' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Arbitrage</h1><p>Compare venues and watch the tokens you care about. Estimates only, no trading.</p></div>
    <div className="stack"><WatchlistPanel /><Radar /></div>
  </>;
}

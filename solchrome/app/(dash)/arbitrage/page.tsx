import Attribution from '@/components/Attribution';
import Radar from '@/components/Radar';
import RealityCheck from '@/components/RealityCheck';
import { WatchlistPanel } from '@/components/Watchlist';

export const metadata = { title: 'Arbitrage' };

export default function Page() {
  return <>
    <div className="page-head"><h1>Arbitrage</h1><p>Compare Solana DEXs and watch the tokens you care about. Open a token to trade a route from your own wallet.</p></div>
    <div className="stack"><RealityCheck /><WatchlistPanel /><Radar /></div>
    <Attribution />
  </>;
}
